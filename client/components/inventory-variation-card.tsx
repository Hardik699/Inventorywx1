import { TablePagination, usePagination } from "@/components/inventory-pagination";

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

export const formatDifference = (value: number) => {
  if (value > 0) return <span className="font-mono text-emerald-300">+{formatQuantity(value)}</span>;
  if (value < 0) return <span className="font-mono text-red-300">{formatQuantity(value)}</span>;
  return <span className="font-mono text-slate-500">0</span>;
};

function ClosingLinesTable({ lines }: { lines: VariationClosingLine[] }) {
  const pager = usePagination(lines);
  return (
    <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Variation</th>
              <th className="px-4 py-3 text-right">System qty</th>
              <th className="px-4 py-3 text-right">Counted qty</th>
              <th className="px-4 py-3 text-right">Difference</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/80">
            {pager.pageItems.map((line) => (
              <tr key={`${line.productName}|${line.variation}|${line.unit}`} className="text-slate-200">
                <td className="px-4 py-3 font-medium text-white">{line.productName}</td>
                <td className="px-4 py-3">{line.category || "—"}</td>
                <td className="px-4 py-3">{line.variation || "—"} {line.unit}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatQuantity(line.systemQuantity)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatQuantity(line.countedQuantity)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatDifference(line.difference)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TablePagination pager={pager} />
    </div>
  );
}

function MovementTable({ variations }: { variations: VariationRow[] }) {
  const pager = usePagination(variations);
  return (
    <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Variation</th>
              <th className="px-4 py-3 text-right">Opening</th>
              <th className="px-4 py-3 text-right">Purchases</th>
              <th className="px-4 py-3 text-right">Transfers in</th>
              <th className="px-4 py-3 text-right">Transfers out</th>
              <th className="px-4 py-3 text-right">Expected</th>
              <th className="px-4 py-3 text-right">Live stock</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/80">
            {pager.pageItems.map((row) => (
              <tr key={`${row.productName}|${row.variation}|${row.unit}`} className="text-slate-200">
                <td className="px-4 py-3 font-medium text-white">{row.productName}</td>
                <td className="px-4 py-3">{row.variation || "—"} {row.unit}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatQuantity(row.opening)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-300">+{formatQuantity(row.purchased)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-300">+{formatQuantity(row.transferIn)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-red-300">-{formatQuantity(row.transferOut)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-cyan-300">{formatQuantity(row.expected)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-white">{formatQuantity(row.live)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TablePagination pager={pager} />
    </div>
  );
}

export function VariationWarehouseCard({ warehouse }: { warehouse: VariationWarehouse }) {
  const closing = warehouse.latestClosing;
  const baseline = warehouse.baseline;

  return (
    <div className="mb-8 space-y-4">
      <h2 className="text-lg font-semibold text-white">{warehouse.warehouseName}</h2>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-200">Latest closing</h3>
        {closing ? (
          <>
            <p className="text-xs text-slate-400">
              {closing.id} · {new Date(closing.recordedAt).toLocaleString("en-IN")} · by {closing.recordedBy || "—"} · {closing.status}
            </p>
            <ClosingLinesTable lines={closing.lines} />
          </>
        ) : (
          <p className="text-sm text-slate-500">No closing stock recorded for this warehouse.</p>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-200">Movement since last approved closing</h3>
        <p className="text-xs text-slate-400">
          {baseline
            ? `Since ${baseline.id} (${new Date(baseline.recordedAt).toLocaleString("en-IN")}). Expected = opening + purchases + transfers in - transfers out.`
            : "No approved closing yet. Counting all approved purchases and transfers from the start."}
        </p>
        <MovementTable variations={warehouse.variations} />
      </div>
    </div>
  );
}
