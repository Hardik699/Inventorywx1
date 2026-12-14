import mongoose from "mongoose";

const inventoryPurchaseSchema = new mongoose.Schema(
  {
    purchaseId: { type: String, required: true, unique: true, index: true },
    legacyId: { type: String, unique: true, sparse: true },
    warehouseId: { type: String, required: true },
    warehouseName: { type: String, required: true },
    vendor: { type: String, required: true },
    invoice: { type: String, required: true },
    purchasedAt: { type: String, required: true },
    items: [{
      productId: { type: String, required: true },
      productName: { type: String, required: true },
      category: { type: String, required: true },
      variation: { type: String, required: true },
      unit: { type: String, required: true },
      price: { type: Number, required: true, min: 0 },
      quantity: { type: Number, required: true, min: 0.01 },
      total: { type: Number, required: true, min: 0 },
    }],
    total: { type: Number, required: true, min: 0 },
    gst: { type: String, default: "" },
    pan: { type: String, default: "" },
    paymentMode: { type: String, default: "" },
    remark: { type: String, default: "" },
    attachments: [{
      originalName: { type: String, required: true },
      filename: { type: String, required: true },
      url: { type: String, required: true },
      mimeType: { type: String, required: true },
      size: { type: Number, required: true },
      uploadedBy: { type: String, default: "" },
      uploadedAt: { type: Date, default: Date.now },
    }],
    status: { type: String, enum: ["Pending", "Approved", "Rejected", "Voided"], default: "Pending", index: true },
    createdBy: { type: String, required: true },
    approvedBy: { type: String, default: "" },
    rejectedBy: { type: String, default: "" },
    activity: [{
      action: { type: String, enum: ["created", "updated", "approved", "rejected", "deleted"], required: true },
      actor: { type: String, required: true },
      timestamp: { type: Date, default: Date.now },
      summary: [{ type: String }],
    }],
  },
  { timestamps: true },
);

export const InventoryPurchase = mongoose.models.InventoryPurchase || mongoose.model("InventoryPurchase", inventoryPurchaseSchema);
