import mongoose from "mongoose";

const inventorySessionSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    username: { type: String, required: true, index: true },
    role: { type: String, enum: ["admin", "it", "hr", "office"], required: true },
    inventoryOnly: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true },
);

export const InventorySession = mongoose.models.InventorySession || mongoose.model("InventorySession", inventorySessionSchema);
