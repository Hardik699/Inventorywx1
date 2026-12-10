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
