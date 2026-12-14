import { createHash } from "crypto";
import { Router, type RequestHandler } from "express";
import { InventoryCatalog } from "../models/InventoryCatalog";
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
  variationId: string;
  price: string;
  lastMovedAt: string | null;
};

const latestDate = (current: string | null, candidate: string) =>
  current && Date.parse(current) >= Date.parse(candidate) ? current : candidate;

const autoVariationId = (identity: Identity) =>
  `VAR-${createHash("sha256")
    .update([identity.productId, identity.variation, identity.unit].join("|"))
    .digest("hex")
    .slice(0, 8)
    .toUpperCase()}`;

const getVariationReport: RequestHandler = async (_req, res) => {
  try {
    const [closings, liveStock, purchases, transfers, catalog] = await Promise.all([
      InventoryClosingStock.find({ status: { $ne: "Rejected" } }).sort({ recordedAt: -1 }).lean(),
      computeStockBalances(),
      InventoryPurchase.find({ status: "Approved" }).lean(),
      InventoryTransfer.find({ status: "Completed" }).lean(),
      InventoryCatalog.findOne({ key: "main" }).lean(),
    ]);

    const variationMeta = new Map<string, { id: string; price: string }>();
    const catalogProducts = (catalog?.products ?? []) as {
      id: string;
      variations?: { id: string; preset: string; unit: string; price: string }[];
    }[];
    for (const product of catalogProducts) {
      for (const variation of product.variations ?? []) {
        variationMeta.set(`${product.id}|${variation.preset}|${variation.unit}`, { id: variation.id, price: variation.price });
      }
    }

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
          const meta = variationMeta.get(`${line.productId}|${line.variation}|${line.unit}`);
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
            variationId: meta?.id || autoVariationId(line),
            price: meta?.price ?? "",
            lastMovedAt: null,
          };
          rows.set(key, row);
        }
        return row;
      };

      for (const line of baseline?.lines ?? []) rowFor(line).opening += line.countedQuantity;

      for (const purchase of purchases) {
        if (purchase.warehouseId !== warehouseId || !afterBaseline(purchase.purchasedAt)) continue;
        for (const item of purchase.items) {
          const row = rowFor(item);
          row.purchased += item.quantity;
          row.lastMovedAt = latestDate(row.lastMovedAt, purchase.purchasedAt);
        }
      }

      for (const transfer of transfers) {
        if (!afterBaseline(transfer.transferredAt)) continue;
        for (const line of transfer.lines) {
          const row = rowFor(line);
          if (transfer.fromWarehouseId === warehouseId) row.transferOut += line.totalQuantity;
          if (transfer.toWarehouseId === warehouseId) row.transferIn += line.totalQuantity;
          if (transfer.fromWarehouseId === warehouseId || transfer.toWarehouseId === warehouseId) {
            row.lastMovedAt = latestDate(row.lastMovedAt, transfer.transferredAt);
          }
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
