import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { InventoryClosingStock } from "../models/InventoryClosingStock";
import { requireInventorySession } from "../middleware/inventoryAuth";

const router = Router();
router.use(requireInventorySession);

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

const listClosingStock: RequestHandler = async (_req, res) => {
  try {
    const records = await InventoryClosingStock.find().sort({ recordedAt: -1 }).limit(200).lean();
    res.json({
      success: true,
      data: records.map((record) => ({
        id: record.closingId,
        warehouseId: record.warehouseId,
        warehouseName: record.warehouseName,
        recordedBy: record.recordedBy,
        recordedAt: record.recordedAt,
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

router.get("/", listClosingStock);
router.post("/", createClosingStock);

export { router as inventoryClosingStockRouter };
