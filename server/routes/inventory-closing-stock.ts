import { Router, type Request, type RequestHandler } from "express";
import { z } from "zod";
import { InventoryClosingStock } from "../models/InventoryClosingStock";
import { isOfficeRole, requireInventorySession, type InventoryAuthenticatedRequest } from "../middleware/inventoryAuth";

const router = Router();
router.use(requireInventorySession);

const ownClosingOnly = (req: Request) =>
  isOfficeRole(req) ? { createdBy: (req as InventoryAuthenticatedRequest).inventoryUsername || "" } : {};

const lineSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  category: z.string(),
  variation: z.string(),
  unit: z.string(),
  systemQuantity: z.number(),
  countedQuantity: z.number(),
});
const recordSchema = z.object({
  closingId: z.string().min(1),
  warehouseId: z.string().min(1),
  warehouseName: z.string().min(1),
  recordedBy: z.string().min(1),
  recordedAt: z.string().min(1),
  lines: z.array(lineSchema).min(1),
});

const updateRecordSchema = recordSchema.omit({ closingId: true });

const listClosingStock: RequestHandler = async (req, res) => {
  try {
    const records = await InventoryClosingStock.find({ status: { $ne: "Rejected" }, ...ownClosingOnly(req) }).sort({ recordedAt: -1 }).limit(200).lean();
    res.json({
      success: true,
      data: records.map((record) => ({
        id: record.closingId,
        warehouseId: record.warehouseId,
        warehouseName: record.warehouseName,
        recordedBy: record.recordedBy,
        recordedAt: record.recordedAt,
        createdAt: record.createdAt?.toISOString(),
        status: record.status ?? "Pending",
        approvedBy: record.approvedBy ?? "",
        approvedAt: record.approvedAt ?? "",
        lines: record.lines,
      })),
    });
  } catch {
    res.status(500).json({ success: false, error: "Could not load closing stock." });
  }
};

const createClosingStock: RequestHandler = async (req, res) => {
  const parsed = recordSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid closing stock data." });
  try {
    const record = parsed.data;
    await InventoryClosingStock.create({
      closingId: record.closingId,
      warehouseId: record.warehouseId,
      warehouseName: record.warehouseName,
      recordedBy: record.recordedBy,
      createdBy: (req as InventoryAuthenticatedRequest).inventoryUsername || "",
      recordedAt: record.recordedAt,
      lines: record.lines,
    });
    res.status(201).json({ success: true });
  } catch (error) {
    const duplicate = typeof error === "object" && error !== null && "code" in error && error.code === 11000;
    res.status(duplicate ? 409 : 500).json({
      success: false,
      error: duplicate ? "This closing stock ID already exists." : "Could not save closing stock.",
    });
  }
};

const updateClosingStock: RequestHandler = async (req, res) => {
  const parsed = updateRecordSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid closing stock data." });
  try {
    const record = parsed.data;
    const result = await InventoryClosingStock.updateOne(
      { closingId: req.params.id, status: { $ne: "Approved" }, ...ownClosingOnly(req) },
      {
        warehouseId: record.warehouseId,
        warehouseName: record.warehouseName,
        recordedBy: record.recordedBy,
        recordedAt: record.recordedAt,
        lines: record.lines,
      },
    );
    if (!result.matchedCount) return res.status(404).json({ success: false, error: "Pending closing stock not found." });
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: "Could not update closing stock." });
  }
};

const deleteClosingStock: RequestHandler = async (req, res) => {
  try {
    const result = await InventoryClosingStock.deleteOne({ closingId: req.params.id, status: { $ne: "Approved" }, ...ownClosingOnly(req) });
    if (!result.deletedCount) return res.status(404).json({ success: false, error: "Pending closing stock not found." });
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: "Could not delete closing stock." });
  }
};

const approveClosingStock: RequestHandler = async (req, res) => {
  const { inventoryUsername, inventoryRole } = req as InventoryAuthenticatedRequest;
  if (!["admin", "it", "hr"].includes(inventoryRole || "")) return res.status(403).json({ success: false, error: "You cannot approve closing stock." });
  try {
    const result = await InventoryClosingStock.updateOne(
      { closingId: req.params.id, status: { $ne: "Approved" } },
      { status: "Approved", approvedBy: inventoryUsername ?? "", approvedAt: new Date().toISOString() },
    );
    if (!result.matchedCount) return res.status(404).json({ success: false, error: "Closing stock not found or already approved." });
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: "Could not approve closing stock." });
  }
};

const rejectClosingStock: RequestHandler = async (req, res) => {
  const { inventoryUsername, inventoryRole } = req as InventoryAuthenticatedRequest;
  if (!["admin", "it", "hr"].includes(inventoryRole || "")) return res.status(403).json({ success: false, error: "You cannot reject closing stock." });
  try {
    const result = await InventoryClosingStock.updateOne(
      { closingId: req.params.id, status: "Pending" },
      { status: "Rejected", rejectedBy: inventoryUsername ?? "" },
    );
    if (!result.matchedCount) return res.status(404).json({ success: false, error: "Pending closing stock not found." });
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: "Could not reject closing stock." });
  }
};

router.get("/", listClosingStock);
router.post("/", createClosingStock);
router.put("/:id", updateClosingStock);
router.delete("/:id", deleteClosingStock);
router.post("/:id/approve", approveClosingStock);
router.post("/:id/reject", rejectClosingStock);

export { router as inventoryClosingStockRouter };
