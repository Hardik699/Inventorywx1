import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { InventoryCatalog } from "../models/InventoryCatalog";
import { InventoryLog } from "../models/InventoryLog";
import { requireInventorySession } from "../middleware/inventoryAuth";

const router = Router();
router.use(requireInventorySession);

const variationSchema = z.object({
  id: z.string(),
  preset: z.string(),
  unit: z.string(),
  price: z.string(),
});
const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  variations: z.array(variationSchema),
});
const warehouseSchema = z.object({
  id: z.string(),
  name: z.string(),
  address: z.string(),
});
const catalogPatchSchema = z.object({
  products: z.array(productSchema).optional(),
  warehouses: z.array(warehouseSchema).optional(),
  categories: z.array(z.string()).optional(),
  vendors: z.array(z.string()).optional(),
  variationOptions: z.array(z.string()).optional(),
  unitOptions: z.array(z.string()).optional(),
});
const logSchema = z.object({
  id: z.string(),
  productId: z.string(),
  action: z.enum(["created", "updated", "deleted"]),
  actor: z.string().optional(),
  timestamp: z.string(),
  before: z.any().nullable(),
  after: z.any().nullable(),
});

const getCatalog: RequestHandler = async (_req, res) => {
  try {
    const catalog = await InventoryCatalog.findOneAndUpdate(
      { key: "main" },
      { $setOnInsert: { key: "main" } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();
    res.json({
      success: true,
      data: {
        products: catalog.products,
        warehouses: catalog.warehouses,
        categories: catalog.categories,
        vendors: catalog.vendors,
        variationOptions: catalog.variationOptions,
        unitOptions: catalog.unitOptions,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: "Could not load inventory data." });
  }
};

const patchCatalog: RequestHandler = async (req, res) => {
  const parsed = catalogPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid inventory data." });
  try {
    await InventoryCatalog.updateOne({ key: "main" }, { $set: parsed.data }, { upsert: true });
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: "Could not save inventory data." });
  }
};

const listLogs: RequestHandler = async (_req, res) => {
  try {
    const records = await InventoryLog.find().sort({ createdAt: -1 }).limit(500).lean();
    res.json({
      success: true,
      data: records.map((record) => ({
        id: record.logId,
        productId: record.productId,
        action: record.action,
        actor: record.actor,
        timestamp: record.timestamp,
        before: record.before,
        after: record.after,
      })),
    });
  } catch {
    res.status(500).json({ success: false, error: "Could not load product logs." });
  }
};

const saveLogs: RequestHandler = async (req, res) => {
  const parsed = z.object({ logs: z.array(logSchema).min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid log data." });
  try {
    await InventoryLog.bulkWrite(
      parsed.data.logs.map((log) => ({
        updateOne: {
          filter: { logId: log.id },
          update: {
            $setOnInsert: {
              logId: log.id,
              productId: log.productId,
              action: log.action,
              actor: log.actor || "Unknown user",
              timestamp: log.timestamp,
              before: log.before,
              after: log.after,
            },
          },
          upsert: true,
        },
      })),
    );
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: "Could not save product logs." });
  }
};

router.get("/", getCatalog);
router.patch("/", patchCatalog);
router.get("/logs", listLogs);
router.post("/logs", saveLogs);

export { router as inventoryCatalogRouter };
