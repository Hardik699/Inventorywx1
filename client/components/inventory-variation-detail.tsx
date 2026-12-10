import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  findClosingLine,
  formatDate,
  formatQuantity,
  latestMovement,
  type VariationWarehouse,
} from "@/lib/inventory-variation";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 text-sm text-white">{children}</dd>
    </div>
  );
}

const signed = (value: number) => (value > 0 ? `+${formatQuantity(value)}` : formatQuantity(value));

type Props = {
  warehouse: VariationWarehouse;
  onBack: () => void;
};

export function VariationDetail({ warehouse, onBack }: Props) {
  const { latestClosing, baseline, variations } = warehouse;

  return (
    <section>
      <div className="mb-5 flex items-center gap-3 sm:mb-6">
        <Button type="button" variant="ghost" size="icon" onClick={onBack} className="text-slate-300 hover:bg-slate-800 hover:text-white" aria-label="Back to variation report">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Closing detail</p>
          <h1 className="mt-1 font-mono text-2xl font-bold text-white sm:text-3xl">{latestClosing?.id || "—"}</h1>
          <p className="mt-1 text-sm text-slate-400">{warehouse.warehouseName} · {variations.length} variation{variations.length === 1 ? "" : "s"}</p>
        </div>
      </div>

      <section className="mb-4 rounded-xl border border-slate-700 bg-slate-900/50 p-5">
        <h2 className="mb-4 font-semibold text-white">Closing summary</h2>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Warehouse">{warehouse.warehouseName}</Field>
          <Field label="Closing date">{latestClosing ? formatDate(latestClosing.recordedAt) : "—"}</Field>
          <Field label="Status">{latestClosing?.status || "—"}</Field>
          <Field label="Recorded by">{latestClosing?.recordedBy || "—"}</Field>
          <Field label="Last movement">{formatDate(latestMovement(variations))}</Field>
          <Field label="Baseline closing">{baseline ? `${baseline.id} · ${formatDate(baseline.recordedAt)}` : "No approved closing"}</Field>
        </dl>
      </section>

      <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1200px] text-left text-sm">
            <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Variation ID</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Variation</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3 text-right">Opening</th>
                <th className="px-4 py-3 text-right">Purchased</th>
                <th className="px-4 py-3 text-right">Transfer in</th>
                <th className="px-4 py-3 text-right">Transfer out</th>
                <th className="px-4 py-3 text-right">Expected</th>
                <th className="px-4 py-3 text-right">Live stock</th>
                <th className="px-4 py-3 text-right">Counted</th>
                <th className="px-4 py-3 text-right">Difference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/80">
              {variations.length === 0 && (
                <tr><td colSpan={13} className="px-4 py-10 text-center text-slate-400">No variations in this closing.</td></tr>
              )}
              {variations.map((row) => {
                const closingLine = findClosingLine(warehouse, row);
                return (
                  <tr key={`${row.productId}|${row.variation}|${row.unit}`} className="text-slate-200">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-cyan-300">{row.variationId || "—"}</td>
                    <td className="px-4 py-3 font-medium text-white">{row.productName}</td>
                    <td className="px-4 py-3">{row.variation || "—"}</td>
                    <td className="px-4 py-3">{row.unit || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3">{row.price || "—"}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatQuantity(row.opening)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">+{formatQuantity(row.purchased)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">+{formatQuantity(row.transferIn)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">-{formatQuantity(row.transferOut)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatQuantity(row.expected)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatQuantity(row.live)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {closingLine ? formatQuantity(closingLine.countedQuantity) : "Not counted"}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {closingLine ? signed(closingLine.difference) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
