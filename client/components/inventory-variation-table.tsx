import { TablePagination, usePagination } from "@/components/inventory-pagination";
import { formatDate, latestMovement, type VariationWarehouse } from "@/lib/inventory-variation";

type Props = {
  warehouses: VariationWarehouse[];
  onSelect: (warehouse: VariationWarehouse) => void;
};

export function VariationTable({ warehouses, onSelect }: Props) {
  const pager = usePagination(warehouses);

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
            {!warehouses.length && (
              <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-400">No variations to show.</td></tr>
            )}
            {pager.pageItems.map((warehouse) => (
              <tr
                key={warehouse.warehouseId}
                onClick={() => onSelect(warehouse)}
                className="cursor-pointer text-slate-200 hover:bg-slate-800/40"
              >
                <td className="px-4 py-3 font-mono text-cyan-300">
                  <span className="block max-w-md break-all">
                    {warehouse.variations.map((row) => row.variationId).join(", ") || "—"}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-300">{formatDate(latestMovement(warehouse.variations))}</td>
                <td className="px-4 py-3 text-slate-300">{warehouse.warehouseName}</td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-300">{warehouse.latestClosing?.id || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TablePagination pager={pager} />
    </div>
  );
}
