import { Router, type Request, type RequestHandler } from "express";
import { z } from "zod";
import { InventoryPurchase } from "../models/InventoryPurchase";
import { InventoryCounter } from "../models/InventoryCounter";
import { computeStockBalances } from "../lib/inventory-stock";
import { isOfficeRole, requireInventorySession, type InventoryAuthenticatedRequest } from "../middleware/inventoryAuth";

const currentActor = (req: Request) => (req as InventoryAuthenticatedRequest).inventoryUsername || "Unknown user";
const ownPurchasesOnly = (req: Request) => (isOfficeRole(req) ? { createdBy: currentActor(req) } : {});

const router = Router();
const itemSchema = z.object({
  productId: z.string().min(1),
  productName: z.string().min(1),
  category: z.string().min(1),
  variation: z.string().min(1),
  unit: z.string().min(1),
  price: z.number().min(0),
  quantity: z.number().positive(),
  total: z.number().min(0),
});
const purchaseSchema = z.object({
  warehouseId: z.string().min(1),
  warehouseName: z.string().min(1),
  vendor: z.string().min(1),
  invoice: z.string().min(1),
  purchasedAt: z.string().min(1),
  items: z.array(itemSchema).min(1),
  total: z.number().min(0),
});

const findDuplicateItem = (items: z.infer<typeof itemSchema>[]) => {
  const seen = new Set<string>();
  return items.find((item) => {
    const key = `${item.productId}::${item.variation.trim().toLowerCase()}`;
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  });
};

async function hasDuplicateBill(vendor: string, invoice: string, excludePurchaseId?: string) {
  const existing = await InventoryPurchase.exists({
    vendor,
    invoice,
    status: { $nin: ["Voided", "Rejected"] },
    ...(excludePurchaseId ? { purchaseId: { $ne: excludePurchaseId } } : {}),
  }).collation({ locale: "en", strength: 2 });
  return Boolean(existing);
}

async function nextPurchaseId() {
  const year = new Date().getFullYear();
  const counter = await InventoryCounter.findOneAndUpdate(
    { key: `purchase-${year}` },
    { $inc: { sequence: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return `PO-${year}-${String(counter.sequence).padStart(5, "0")}`;
}

const list: RequestHandler = async (req, res) => {
  try {
    const purchases = await InventoryPurchase.find({ status: { $nin: ["Voided", "Rejected"] }, ...ownPurchasesOnly(req) }).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: purchases });
  } catch {
    res.status(500).json({ success: false, error: "Could not load purchases." });
  }
};

const activity: RequestHandler = async (req, res) => {
  try {
    const records = await InventoryPurchase.find({ ...ownPurchasesOnly(req) }, { purchaseId: 1, invoice: 1, activity: 1 }).sort({ updatedAt: -1 }).lean();
    const entries = records.flatMap((purchase) => purchase.activity.map((entry: any) => ({
      ...entry,
      purchaseId: purchase.purchaseId,
      invoice: purchase.invoice,
    })));
    res.json({ success: true, data: entries });
  } catch {
    res.status(500).json({ success: false, error: "Could not load purchase history." });
  }
};

const pendingCount: RequestHandler = async (_req, res) => {
  try {
    const count = await InventoryPurchase.countDocuments({ status: "Pending" });
    res.json({ success: true, data: { count } });
  } catch {
    res.status(500).json({ success: false, error: "Could not load pending purchases." });
  }
};

const stock: RequestHandler = async (_req, res) => {
  try {
    res.json({ success: true, data: await computeStockBalances() });
  } catch {
    res.status(500).json({ success: false, error: "Could not load live stock." });
  }
};

const create: RequestHandler = async (req, res) => {
  const parsed = purchaseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Complete all purchase fields and items." });
  const duplicateItem = findDuplicateItem(parsed.data.items);
  if (duplicateItem) {
    return res.status(409).json({ success: false, error: `${duplicateItem.productName} (${duplicateItem.variation}) is already in this purchase.` });
  }
  try {
    if (await hasDuplicateBill(parsed.data.vendor, parsed.data.invoice)) {
      return res.status(409).json({ success: false, error: "This bill or invoice number is already recorded for this vendor." });
    }
    const purchaseId = await nextPurchaseId();
    const purchase = await InventoryPurchase.create({
      ...parsed.data,
      purchaseId,
      createdBy: currentActor(req),
      status: "Pending",
      activity: [{ action: "created", actor: currentActor(req), summary: [`Purchase submitted for IT, HR, and CO approval`] }],
    });
    res.status(201).json({ success: true, data: purchase });
  } catch {
    res.status(500).json({ success: false, error: "Could not submit the purchase." });
  }
};

const migrate: RequestHandler = async (req, res) => {
  const entries = z.array(z.object({ id: z.string(), purchase: purchaseSchema, status: z.enum(["Pending", "Approved"]).optional() })).safeParse(req.body);
  if (!entries.success) return res.status(400).json({ success: false, error: "Invalid saved purchase data." });
  try {
    for (const entry of entries.data) {
      if (await InventoryPurchase.exists({ legacyId: entry.id })) continue;
      await InventoryPurchase.create({
        ...entry.purchase,
        purchaseId: await nextPurchaseId(),
        legacyId: entry.id,
        createdBy: currentActor(req),
        status: entry.status || "Pending",
        activity: [{ action: "created", actor: currentActor(req), summary: ["Purchase imported into approval workflow"] }],
      });
    }
    const purchases = await InventoryPurchase.find({ status: { $nin: ["Voided", "Rejected"] }, ...ownPurchasesOnly(req) }).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: purchases });
  } catch {
    res.status(500).json({ success: false, error: "Could not migrate saved purchases." });
  }
};

const update: RequestHandler = async (req, res) => {
  const parsed = purchaseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Complete all purchase fields and items." });
  const duplicateItem = findDuplicateItem(parsed.data.items);
  if (duplicateItem) {
    return res.status(409).json({ success: false, error: `${duplicateItem.productName} (${duplicateItem.variation}) is already in this purchase.` });
  }
  try {
    if (await hasDuplicateBill(parsed.data.vendor, parsed.data.invoice, req.params.purchaseId)) {
      return res.status(409).json({ success: false, error: "This bill or invoice number is already recorded for this vendor." });
    }
    const purchase = await InventoryPurchase.findOneAndUpdate(
      { purchaseId: req.params.purchaseId, status: { $in: ["Pending", "Approved"] }, ...ownPurchasesOnly(req) },
      { $set: parsed.data, $push: { activity: { action: "updated", actor: currentActor(req), summary: ["Purchase details updated"] } } },
      { new: true, runValidators: true },
    );
    if (!purchase) return res.status(404).json({ success: false, error: "Purchase not found." });
    res.json({ success: true, data: purchase });
  } catch {
    res.status(500).json({ success: false, error: "Could not update the purchase." });
  }
};

const approve: RequestHandler = async (req, res) => {
  try {
    if (!["admin", "it", "hr"].includes((req as InventoryAuthenticatedRequest).inventoryRole || "")) {
      return res.status(403).json({ success: false, error: "You cannot approve purchases." });
    }
    const purchase = await InventoryPurchase.findOneAndUpdate(
      { purchaseId: req.params.purchaseId, status: "Pending" },
      {
        $set: { status: "Approved", approvedBy: currentActor(req) },
        $push: { activity: { action: "approved", actor: currentActor(req), summary: ["Approved; item quantities added to Live Stock"] } },
      },
      { new: true },
    );
    if (!purchase) return res.status(409).json({ success: false, error: "This purchase is no longer pending." });
    res.json({ success: true, data: purchase });
  } catch {
    res.status(500).json({ success: false, error: "Could not approve the purchase." });
  }
};

const reject: RequestHandler = async (req, res) => {
  try {
    if (!["admin", "it", "hr"].includes((req as InventoryAuthenticatedRequest).inventoryRole || "")) {
      return res.status(403).json({ success: false, error: "You cannot reject purchases." });
    }
    const purchase = await InventoryPurchase.findOneAndUpdate(
      { purchaseId: req.params.purchaseId, status: "Pending" },
      {
        $set: { status: "Rejected", rejectedBy: currentActor(req) },
        $push: { activity: { action: "rejected", actor: currentActor(req), summary: ["Rejected; stock was not changed"] } },
      },
      { new: true },
    );
    if (!purchase) return res.status(409).json({ success: false, error: "This purchase is no longer pending." });
    res.json({ success: true, data: purchase });
  } catch {
    res.status(500).json({ success: false, error: "Could not reject the purchase." });
  }
};

const remove: RequestHandler = async (req, res) => {
  try {
    const purchase = await InventoryPurchase.findOneAndUpdate(
      { purchaseId: req.params.purchaseId, status: { $ne: "Voided" }, ...ownPurchasesOnly(req) },
      {
        $set: { status: "Voided" },
        $push: { activity: { action: "deleted", actor: currentActor(req), summary: ["Purchase deleted from active records"] } },
      },
      { new: true },
    );
    if (!purchase) return res.status(404).json({ success: false, error: "Purchase not found." });
    res.json({ success: true, data: purchase });
  } catch {
    res.status(500).json({ success: false, error: "Could not delete the purchase." });
  }
};

router.use(requireInventorySession);
router.get("/", list);
router.get("/activity", activity);
router.get("/pending-count", pendingCount);
router.get("/stock", stock);
router.post("/", create);
router.post("/migrate", migrate);
router.put("/:purchaseId", update);
router.post("/:purchaseId/approve", approve);
router.post("/:purchaseId/reject", reject);
router.delete("/:purchaseId", remove);

export { router as inventoryPurchasesRouter };
