import mongoose from "mongoose";

const transferLineSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    productName: { type: String, required: true },
    category: { type: String, default: "" },
    variation: { type: String, default: "" },
    unit: { type: String, default: "" },
    available: { type: Number, default: 0 },
    cartons: { type: Number, default: 0 },
    extraQuantity: { type: Number, default: 0 },
    quantityPerCarton: { type: Number, default: 0 },
    gramWeight: { type: Number, default: 0 },
    totalQuantity: { type: Number, required: true },
    totalWeightKg: { type: Number, default: 0 },
  },
  { _id: false },
);

const inventoryTransferSchema = new mongoose.Schema(
  {
    challanNumber: { type: String, required: true, unique: true },
    fromWarehouseId: { type: String, required: true, index: true },
    fromWarehouseName: { type: String, required: true },
    toWarehouseId: { type: String, required: true, index: true },
    toWarehouseName: { type: String, required: true },
    transferredAt: { type: String, required: true, index: true },
    recordedBy: { type: String, default: "" },
    status: { type: String, enum: ["Pending", "Completed", "Rejected"], default: "Pending", index: true },
    rejectedBy: { type: String, default: "" },
    totalQuantity: { type: Number, default: 0 },
    totalWeightKg: { type: Number, default: 0 },
    lines: { type: [transferLineSchema], default: [] },
  },
  { timestamps: true },
);

export const InventoryTransfer =
  mongoose.models.InventoryTransfer ||
  mongoose.model("InventoryTransfer", inventoryTransferSchema);
