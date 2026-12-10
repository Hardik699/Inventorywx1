import mongoose from "mongoose";

const inventoryLogSchema = new mongoose.Schema(
  {
    logId: { type: String, required: true, unique: true },
    productId: { type: String, required: true, index: true },
    action: { type: String, enum: ["created", "updated", "deleted"], required: true },
    actor: { type: String, default: "Unknown user" },
    timestamp: { type: String, required: true },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

export const InventoryLog = mongoose.models.InventoryLog || mongoose.model("InventoryLog", inventoryLogSchema);
