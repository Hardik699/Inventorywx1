import { Router, type Request, type RequestHandler } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { InventoryTransfer } from "../models/InventoryTransfer";
import { InventoryCounter } from "../models/InventoryCounter";
import { isOfficeRole, requireInventorySession, type InventoryAuthenticatedRequest } from "../middleware/inventoryAuth";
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
  fromWarehouseId: z.string().min(1),
  fromWarehouseName: z.string().min(1),
  toWarehouseId: z.string().min(1),
  toWarehouseName: z.string().min(1),
  transferredAt: z.string().min(1),
  lines: z.array(lineSchema).min(1),
});

const roundWeight = (value: number) => Math.round(value * 1000) / 1000;

const ownTransfersOnly = (req: Request) =>
  isOfficeRole(req) ? { recordedBy: (req as InventoryAuthenticatedRequest).inventoryUsername || "" } : {};

async function nextTransferId() {
  const year = new Date().getFullYear();
  const counter = await InventoryCounter.findOneAndUpdate(
    { key: `transfer-${year}` },
    { $inc: { sequence: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return `ST-${year}-${String(counter.sequence).padStart(5, "0")}`;
}

const listTransfers: RequestHandler = async (req, res) => {
  try {
    const records = await InventoryTransfer.find({ status: { $ne: "Rejected" }, ...ownTransfersOnly(req) }).sort({ transferredAt: -1 }).limit(200).lean();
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
        createdAt: record.createdAt?.toISOString(),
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

type TransferInput = z.infer<typeof transferSchema>;

async function prepareTransfer(transfer: TransferInput) {
  if (transfer.fromWarehouseId === transfer.toWarehouseId) {
    return { error: "Choose different source and destination locations." };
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
    return { error: "Every product must have a quantity above zero." };
  }

  const balances = new Map((await computeStockBalances()).map((balance) => [balanceKey(balance), balance.quantity]));
  const checkedLines = lines.map((line) => ({
    ...line,
    available: balances.get(balanceKey({ productId: line.productId, warehouseId: transfer.fromWarehouseId, variation: line.variation, unit: line.unit })) ?? 0,
  }));
  const shortLine = checkedLines.find((line) => line.totalQuantity > line.available);
  if (shortLine) {
    return { error: `${shortLine.productName} ${shortLine.variation} has only ${shortLine.available} available.` };
  }

  return {
    lines: checkedLines,
    totalQuantity: checkedLines.reduce((sum, line) => sum + line.totalQuantity, 0),
    totalWeightKg: roundWeight(checkedLines.reduce((sum, line) => sum + line.totalWeightKg, 0)),
  };
}

const createTransfer: RequestHandler = async (req, res) => {
  const parsed = transferSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid stock transfer data." });
  const transfer = parsed.data;

  try {
    const prepared = await prepareTransfer(transfer);
    if ("error" in prepared) return res.status(400).json({ success: false, error: prepared.error });

    const actor = (req as InventoryAuthenticatedRequest).inventoryUsername || "Unknown user";
    await InventoryTransfer.create({
      challanNumber: await nextTransferId(),
      fromWarehouseId: transfer.fromWarehouseId,
      fromWarehouseName: transfer.fromWarehouseName,
      toWarehouseId: transfer.toWarehouseId,
      toWarehouseName: transfer.toWarehouseName,
      transferredAt: transfer.transferredAt,
      recordedBy: actor,
      totalQuantity: prepared.totalQuantity,
      totalWeightKg: prepared.totalWeightKg,
      lines: prepared.lines,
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

const updateTransfer: RequestHandler = async (req, res) => {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, error: "Invalid transfer ID." });
  const parsed = transferSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid stock transfer data." });
  const transfer = parsed.data;

  try {
    const existing = await InventoryTransfer.findOne({ _id: id, ...ownTransfersOnly(req) });
    if (!existing) return res.status(404).json({ success: false, error: "Transfer not found." });
    if (existing.status !== "Pending") {
      return res.status(400).json({ success: false, error: "Only pending transfers can be edited." });
    }

    const prepared = await prepareTransfer(transfer);
    if ("error" in prepared) return res.status(400).json({ success: false, error: prepared.error });

    existing.set({
      fromWarehouseId: transfer.fromWarehouseId,
      fromWarehouseName: transfer.fromWarehouseName,
      toWarehouseId: transfer.toWarehouseId,
      toWarehouseName: transfer.toWarehouseName,
      transferredAt: transfer.transferredAt,
      totalQuantity: prepared.totalQuantity,
      totalWeightKg: prepared.totalWeightKg,
      lines: prepared.lines,
    });
    await existing.save();
    res.json({ success: true });
  } catch (error) {
    const duplicate = typeof error === "object" && error !== null && "code" in error && error.code === 11000;
    res.status(duplicate ? 409 : 500).json({
      success: false,
      error: duplicate ? "This challan number already exists." : "Could not update stock transfer.",
    });
  }
};

const completeTransfer: RequestHandler = async (req, res) => {
  const { inventoryRole } = req as InventoryAuthenticatedRequest;
  if (!["admin", "it", "hr"].includes(inventoryRole || "")) return res.status(403).json({ success: false, error: "You cannot approve stock transfers." });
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

const rejectTransfer: RequestHandler = async (req, res) => {
  const { inventoryRole, inventoryUsername } = req as InventoryAuthenticatedRequest;
  if (!["admin", "it", "hr"].includes(inventoryRole || "")) return res.status(403).json({ success: false, error: "You cannot reject stock transfers." });
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, error: "Invalid transfer ID." });
  try {
    const result = await InventoryTransfer.updateOne(
      { _id: id, status: "Pending" },
      { status: "Rejected", rejectedBy: inventoryUsername ?? "" },
    );
    if (!result.matchedCount) return res.status(404).json({ success: false, error: "Pending transfer not found." });
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: "Could not reject stock transfer." });
  }
};

const deleteTransfer: RequestHandler = async (req, res) => {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, error: "Invalid transfer ID." });
  try {
    const result = await InventoryTransfer.deleteOne({ _id: id, ...ownTransfersOnly(req) });
    if (!result.deletedCount) return res.status(404).json({ success: false, error: "Transfer not found." });
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: "Could not delete stock transfer." });
  }
};

router.get("/", listTransfers);
router.post("/", createTransfer);
router.put("/:id", updateTransfer);
router.patch("/:id/complete", completeTransfer);
router.post("/:id/reject", rejectTransfer);
router.delete("/:id", deleteTransfer);

export { router as inventoryStockTransferRouter };
