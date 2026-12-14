import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { InventoryCounter } from "../models/InventoryCounter";
import { InventoryReportExport } from "../models/InventoryReportExport";
import { isOfficeRole, requireInventorySession, type InventoryAuthenticatedRequest } from "../middleware/inventoryAuth";

const router = Router();
const exportSchema = z.object({
  reportKind: z.enum(["purchases", "category", "vendor", "warehouse"]),
  format: z.enum(["excel", "pdf"]),
  dateFrom: z.string().default(""),
  dateTo: z.string().default(""),
  warehouseName: z.string().max(200).default("All warehouses"),
});

const list: RequestHandler = async (_req, res) => {
  try {
    const exports = await InventoryReportExport.find().sort({ createdAt: -1 }).limit(500).lean();
    res.json({ success: true, data: exports });
  } catch {
    res.status(500).json({ success: false, error: "Could not load report export history." });
  }
};

const create: RequestHandler = async (req, res) => {
  const parsed = exportSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid report export details." });
  try {
    const year = new Date().getFullYear();
    const counter = await InventoryCounter.findOneAndUpdate(
      { key: `report-export-${year}` },
      { $inc: { sequence: 1 } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    const exportedBy = (req as InventoryAuthenticatedRequest).inventoryUsername || "Unknown user";
    const record = await InventoryReportExport.create({
      ...parsed.data,
      exportId: `EXP-${year}-${String(counter.sequence).padStart(5, "0")}`,
      exportedBy,
    });
    res.status(201).json({ success: true, data: record });
  } catch {
    res.status(500).json({ success: false, error: "Could not save report export history." });
  }
};

router.use(requireInventorySession, (req, res, next) => {
  if (isOfficeRole(req)) return res.status(403).json({ success: false, error: "Reports are not available for office users." });
  next();
});
router.get("/", list);
router.post("/", create);

export { router as inventoryReportExportsRouter };
