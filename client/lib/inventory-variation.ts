export type VariationClosingLine = {
  productName: string;
  category: string;
  variation: string;
  unit: string;
  systemQuantity: number;
  countedQuantity: number;
  difference: number;
};

export type VariationRow = {
  productId: string;
  productName: string;
  category: string;
  variation: string;
  unit: string;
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

export type VariationWarehouse = {
  warehouseId: string;
  warehouseName: string;
  latestClosing: {
    id: string;
    recordedAt: string;
    recordedBy: string;
    status: "Pending" | "Approved";
    lines: VariationClosingLine[];
  } | null;
  baseline: { id: string; recordedAt: string } | null;
  variations: VariationRow[];
};

export const formatQuantity = (value: number) => Number(value.toFixed(3)).toLocaleString("en-IN");

export const formatDate = (value: string | null) => (value ? new Date(value).toLocaleString("en-IN") : "—");

export const latestMovement = (variations: VariationRow[]) =>
  variations.reduce<string | null>(
    (latest, row) =>
      row.lastMovedAt && (!latest || Date.parse(row.lastMovedAt) > Date.parse(latest)) ? row.lastMovedAt : latest,
    null,
  );

export const findClosingLine = (warehouse: VariationWarehouse, row: VariationRow) =>
  warehouse.latestClosing?.lines.find(
    (line) => line.productName === row.productName && line.variation === row.variation && line.unit === row.unit,
  ) ?? null;

export const nextVariationId = (existingIds: string[]) => {
  const highest = existingIds.reduce((max, id) => {
    const match = id.match(/^VID-(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `VID-${String(highest + 1).padStart(3, "0")}`;
};
