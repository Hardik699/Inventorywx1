import { Router, type RequestHandler } from "express";
import { InventoryClosingStock } from "../models/InventoryClosingStock";
import { InventoryPurchase } from "../models/InventoryPurchase";
import { InventoryTransfer } from "../models/InventoryTransfer";
import { requireInventorySession } from "../middleware/inventoryAuth";
import { balanceKey, computeStockBalances } from "../lib/inventory-stock";

const router = Router();
router.use(requireInventorySession);

type Identity = {
  productId: string;
  productName: string;
  category: string;
  variation: string;
  unit: string;
};

type VariationRow = Identity & {
  opening: number;
  purchased: number;
  transferIn: number;
  transferOut: number;
  expected: number;
  live: number;
};

const getVariationReport: RequestHandler = async (_req, res) => {
  try {
    const [closings, liveStock, purchases, transfers] = await Promise.all([
      InventoryClosingStock.find().sort({ recordedAt: -1 }).lean(),
      computeStockBalances(),
      InventoryPurchase.find({ status: "Approved" }).lean(),
      InventoryTransfer.find({ status: { $ne: "Pending" } }).lean(),
    ]);

    const warehouses = new Map<string, string>();
    for (const closing of closings) warehouses.set(closing.warehouseId, closing.warehouseName);

    const data = [...warehouses].map(([warehouseId, warehouseName]) => {
      const latest = closings.find((closing) => closing.warehouseId === warehouseId);
      const baseline = closings.find((closing) => closing.warehouseId === warehouseId && closing.status === "Approved");
      const baselineTime = baseline ? Date.parse(baseline.recordedAt) : NaN;
      const afterBaseline = (value: string) => !baseline || Date.parse(value) > baselineTime;

      const rows = new Map<string, VariationRow>();
      const rowFor = (line: Identity) => {
        const key = balanceKey({ productId: line.productId, warehouseId, variation: line.variation, unit: line.unit });
        let row = rows.get(key);
        if (!row) {
          row = {
            productId: line.productId,
            productName: line.productName,
            category: line.category,
            variation: line.variation,
            unit: line.unit,
            opening: 0,
            purchased: 0,
            transferIn: 0,
            transferOut: 0,
            expected: 0,
            live: 0,
          };
          rows.set(key, row);
        }
        return row;
      };

      for (const line of baseline?.lines ?? []) rowFor(line).opening += line.countedQuantity;

      for (const purchase of purchases) {
        if (purchase.warehouseId !== warehouseId || !afterBaseline(purchase.purchasedAt)) continue;
        for (const item of purchase.items) rowFor(item).purchased += item.quantity;
      }

      for (const transfer of transfers) {
        if (!afterBaseline(transfer.transferredAt)) continue;
        for (const line of transfer.lines) {
          if (transfer.fromWarehouseId === warehouseId) rowFor(line).transferOut += line.totalQuantity;
          if (transfer.toWarehouseId === warehouseId) rowFor(line).transferIn += line.totalQuantity;
        }
      }

      for (const balance of liveStock) {
        if (balance.warehouseId === warehouseId) rowFor(balance).live = balance.quantity;
      }

      const variations = [...rows.values()]
        .map((row) => ({ ...row, expected: row.opening + row.purchased + row.transferIn - row.transferOut }))
        .sort((a, b) => a.productName.localeCompare(b.productName) || a.variation.localeCompare(b.variation));

      return {
        warehouseId,
        warehouseName,
        latestClosing: latest
          ? {
              id: latest.closingId,
              recordedAt: latest.recordedAt,
              recordedBy: latest.recordedBy,
              status: latest.status ?? "Pending",
              lines: latest.lines.map((line) => ({
                productName: line.productName,
                category: line.category,
                variation: line.variation,
                unit: line.unit,
                systemQuantity: line.systemQuantity,
                countedQuantity: line.countedQuantity,
                difference: line.countedQuantity - line.systemQuantity,
              })),
            }
          : null,
        baseline: baseline ? { id: baseline.closingId, recordedAt: baseline.recordedAt } : null,
        variations,
      };
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error("Variation report failed", error);
    res.status(500).json({ success: false, error: "Could not load variation report." });
  }
};

router.get("/", getVariationReport);

export { router as inventoryVariationReportRouter };
