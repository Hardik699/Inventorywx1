import mongoose from "mongoose";

const inventoryReportExportSchema = new mongoose.Schema(
  {
    exportId: { type: String, required: true, unique: true, index: true },
    reportKind: { type: String, enum: ["purchases", "category", "vendor", "warehouse"], required: true },
    format: { type: String, enum: ["excel", "pdf"], required: true },
    exportedBy: { type: String, required: true },
    dateFrom: { type: String, default: "" },
    dateTo: { type: String, default: "" },
    warehouseName: { type: String, default: "All warehouses" },
  },
  { timestamps: true },
);

export const InventoryReportExport = mongoose.models.InventoryReportExport || mongoose.model("InventoryReportExport", inventoryReportExportSchema);
