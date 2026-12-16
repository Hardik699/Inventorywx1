import mongoose from "mongoose";

const inventoryUserSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    username: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    description: { type: String, default: "" },
    role: { type: String, enum: ["admin", "office"], required: true },
  },
  { timestamps: true },
);

export const InventoryUser = mongoose.models.InventoryUser || mongoose.model("InventoryUser", inventoryUserSchema);
