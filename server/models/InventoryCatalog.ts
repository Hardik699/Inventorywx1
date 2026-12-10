import mongoose from "mongoose";

const inventoryCatalogSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    products: { type: [mongoose.Schema.Types.Mixed], default: [] },
    warehouses: { type: [mongoose.Schema.Types.Mixed], default: [] },
    categories: { type: [String], default: [] },
    vendors: { type: [String], default: [] },
    variationOptions: { type: [String], default: ["250 gm", "500 gm", "1 kg", "1 can", "1 tin"] },
    unitOptions: { type: [String], default: ["pack", "kg", "gm", "can", "tin", "pcs", "bottle", "box"] },
  },
  { timestamps: true },
);

export const InventoryCatalog = mongoose.models.InventoryCatalog || mongoose.model("InventoryCatalog", inventoryCatalogSchema);
