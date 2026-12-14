import mongoose from "mongoose";

const closingStockLineSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    productName: { type: String, required: true },
    category: { type: String, default: "" },
    variation: { type: String, default: "" },
    unit: { type: String, default: "" },
    systemQuantity: { type: Number, default: 0 },
    countedQuantity: { type: Number, default: 0 },
  },
  { _id: false },
);

const inventoryClosingStockSchema = new mongoose.Schema(
  {
    closingId: { type: String, required: true, unique: true },
    warehouseId: { type: String, required: true, index: true },
    warehouseName: { type: String, required: true },
    recordedBy: { type: String, required: true },
    createdBy: { type: String, default: "", index: true },
    recordedAt: { type: String, required: true, index: true },
    lines: { type: [closingStockLineSchema], default: [] },
    status: { type: String, enum: ["Pending", "Approved", "Rejected"], default: "Pending", index: true },
    approvedBy: { type: String, default: "" },
    approvedAt: { type: String, default: "" },
    rejectedBy: { type: String, default: "" },
  },
  { timestamps: true },
);

export const InventoryClosingStock =
  mongoose.models.InventoryClosingStock ||
  mongoose.model("InventoryClosingStock", inventoryClosingStockSchema);
