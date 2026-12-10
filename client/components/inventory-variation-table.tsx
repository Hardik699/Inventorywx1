import { TablePagination, usePagination } from "@/components/inventory-pagination";
import { formatDate, type VariationClosingLine, type VariationRow, type VariationWarehouse } from "@/lib/inventory-variation";

export type VariationListItem = {
  key: string;
  row: VariationRow;
  warehouseName: string;
  closingId: string;
  closingLine: VariationClosingLine | null;
  latestClosing: VariationWarehouse["latestClosing"];
  baseline: VariationWarehouse["baseline"];
};

export function flattenVariations(warehouses: VariationWarehouse[]): VariationListItem[] {
  return warehouses.flatMap((warehouse) =>
    warehouse.variations.map((row) => ({
      key: `${warehouse.warehouseId}|${row.productId}|${row.variation}|${row.unit}`,
      row,
      warehouseName: warehouse.warehouseName,
      closingId: warehouse.latestClosing?.id ?? "",
      closingLine:
        warehouse.latestClosing?.lines.find(
          (line) => line.productName === row.productName && line.variation === row.variation && line.unit === row.unit,
        ) ?? null,
      latestClosing: warehouse.latestClosing,
      baseline: warehouse.baseline,
    })),
  );
}

type Props = {
  items: VariationListItem[];
  onSelect: (item: VariationListItem) => void;
};

export function VariationTable({ items, onSelect }: Props) {
  const pager = usePagination(items);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="px-4 py-3">Variation ID</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Warehouse</th>
              <th className="px-4 py-3">Closing ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/80">
            {!items.length && (
              <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-400">No variations to show.</td></tr>
            )}
            {pager.pageItems.map((item) => (
              <tr
                key={item.key}
                onClick={() => onSelect(item)}
                className="cursor-pointer text-slate-200 hover:bg-slate-800/40"
              >
                <td className="whitespace-nowrap px-4 py-3 font-mono text-cyan-300">{item.row.variationId || "—"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-300">{formatDate(item.row.lastMovedAt)}</td>
                <td className="px-4 py-3 text-slate-300">{item.warehouseName}</td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-300">{item.closingId || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TablePagination pager={pager} />
    </div>
  );
}
