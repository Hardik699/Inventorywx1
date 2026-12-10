import { Router, type RequestHandler } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { InventoryTransfer } from "../models/InventoryTransfer";
import { requireInventorySession, type InventoryAuthenticatedRequest } from "../middleware/inventoryAuth";
import { balanceKey, computeStockBalances } from "../lib/inventory-stock";

const router = Router();
router.use(requireInventorySession);

const lineSchema = z.object({
  productId: z.string().min(1),
  productName: z.string().min(1),
  category: z.string(),
  variation: z.string(),
  unit: z.string(),
  cartons: z.number().min(0),
  extraQuantity: z.number().min(0),
  quantityPerCarton: z.number().min(0),
  gramWeight: z.number().min(0),
});
const transferSchema = z.object({
  challanNumber: z.string().trim().min(1),
  fromWarehouseId: z.string().min(1),
  fromWarehouseName: z.string().min(1),
  toWarehouseId: z.string().min(1),
  toWarehouseName: z.string().min(1),
  transferredAt: z.string().min(1),
  lines: z.array(lineSchema).min(1),
});

const roundWeight = (value: number) => Math.round(value * 1000) / 1000;

const listTransfers: RequestHandler = async (_req, res) => {
  try {
    const records = await InventoryTransfer.find().sort({ transferredAt: -1 }).limit(200).lean();
    res.json({
      success: true,
      data: records.map((record) => ({
        id: String(record._id),
        challanNumber: record.challanNumber,
        fromWarehouseId: record.fromWarehouseId,
        fromWarehouseName: record.fromWarehouseName,
        toWarehouseId: record.toWarehouseId,
        toWarehouseName: record.toWarehouseName,
        transferredAt: record.transferredAt,
        recordedBy: record.recordedBy,
        status: record.status ?? "Completed",
        totalQuantity: record.totalQuantity,
        totalWeightKg: record.totalWeightKg,
        lines: record.lines,
      })),
    });
  } catch {
    res.status(500).json({ success: false, error: "Could not load stock transfers." });
  }
};

const createTransfer: RequestHandler = async (req, res) => {
  const parsed = transferSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid stock transfer data." });
  const transfer = parsed.data;
  if (transfer.fromWarehouseId === transfer.toWarehouseId) {
    return res.status(400).json({ success: false, error: "Choose different source and destination locations." });
  }

  const lines = transfer.lines.map((line) => {
    const totalQuantity = line.cartons * line.quantityPerCarton + line.extraQuantity;
    return {
      ...line,
      totalQuantity,
      totalWeightKg: roundWeight((totalQuantity * line.gramWeight) / 1000),
    };
  });
  if (lines.some((line) => line.totalQuantity <= 0)) {
    return res.status(400).json({ success: false, error: "Every product must have a quantity above zero." });
  }

  try {
    const balances = new Map((await computeStockBalances()).map((balance) => [balanceKey(balance), balance.quantity]));
    const checkedLines = lines.map((line) => ({
      ...line,
      available: balances.get(balanceKey({ productId: line.productId, warehouseId: transfer.fromWarehouseId, variation: line.variation, unit: line.unit })) ?? 0,
    }));
    const shortLine = checkedLines.find((line) => line.totalQuantity > line.available);
    if (shortLine) {
      return res.status(400).json({
        success: false,
        error: `${shortLine.productName} ${shortLine.variation} has only ${shortLine.available} available.`,
      });
    }

    const actor = (req as InventoryAuthenticatedRequest).inventoryUsername || "Unknown user";
    await InventoryTransfer.create({
      challanNumber: transfer.challanNumber,
      fromWarehouseId: transfer.fromWarehouseId,
      fromWarehouseName: transfer.fromWarehouseName,
      toWarehouseId: transfer.toWarehouseId,
      toWarehouseName: transfer.toWarehouseName,
      transferredAt: transfer.transferredAt,
      recordedBy: actor,
      totalQuantity: checkedLines.reduce((sum, line) => sum + line.totalQuantity, 0),
      totalWeightKg: roundWeight(checkedLines.reduce((sum, line) => sum + line.totalWeightKg, 0)),
      lines: checkedLines,
    });
    res.status(201).json({ success: true });
  } catch (error) {
    const duplicate = typeof error === "object" && error !== null && "code" in error && error.code === 11000;
    res.status(duplicate ? 409 : 500).json({
      success: false,
      error: duplicate ? "This challan number already exists." : "Could not save stock transfer.",
    });
  }
};

const completeTransfer: RequestHandler = async (req, res) => {
  const { inventoryRole } = req as InventoryAuthenticatedRequest;
  if (inventoryRole !== "admin") return res.status(403).json({ success: false, error: "Only admins can approve stock transfers." });
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, error: "Invalid transfer ID." });
  try {
    const transfer = await InventoryTransfer.findById(id);
    if (!transfer) return res.status(404).json({ success: false, error: "Transfer not found." });
    if (transfer.status !== "Pending") {
      return res.status(400).json({ success: false, error: "Only pending transfers can be completed." });
    }

    const balances = new Map((await computeStockBalances()).map((balance) => [balanceKey(balance), balance.quantity]));
    const shortLine = transfer.lines.find(
      (line) =>
        line.totalQuantity >
        (balances.get(balanceKey({ productId: line.productId, warehouseId: transfer.fromWarehouseId, variation: line.variation, unit: line.unit })) ?? 0),
    );
    if (shortLine) {
      return res.status(400).json({
        success: false,
        error: `${shortLine.productName} ${shortLine.variation} no longer has enough stock to complete this transfer.`,
      });
    }

    transfer.status = "Completed";
    await transfer.save();
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: "Could not complete stock transfer." });
  }
};

const deleteTransfer: RequestHandler = async (req, res) => {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, error: "Invalid transfer ID." });
  try {
    const result = await InventoryTransfer.deleteOne({ _id: id });
    if (!result.deletedCount) return res.status(404).json({ success: false, error: "Transfer not found." });
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: "Could not delete stock transfer." });
  }
};

router.get("/", listTransfers);
router.post("/", createTransfer);
router.patch("/:id/complete", completeTransfer);
router.delete("/:id", deleteTransfer);

export { router as inventoryStockTransferRouter };
