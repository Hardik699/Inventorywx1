import mongoose from "mongoose";

const inventoryCounterSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  sequence: { type: Number, required: true, default: 0 },
});

export const InventoryCounter = mongoose.models.InventoryCounter || mongoose.model("InventoryCounter", inventoryCounterSchema);
