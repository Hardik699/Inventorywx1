import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export type ClosingStockLine = {
  productId: string;
  productName: string;
  category: string;
  variation: string;
  unit: string;
  systemQuantity: number;
  countedQuantity: number;
};

export type ClosingStockRecord = {
  id: string;
  warehouseId: string;
  warehouseName: string;
  recordedBy: string;
  recordedAt: string;
  createdAt?: string;
  status: "Pending" | "Approved";
  approvedBy: string;
  approvedAt: string;
  lines: ClosingStockLine[];
};

type Props = {
  record: ClosingStockRecord;
  onBack: () => void;
};

function formatDifference(value: number) {
  return value > 0 ? `+${value}` : String(value);
}

export default function InventoryClosingStockDetail({ record, onBack }: Props) {
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Inventory count</p>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Closing Stock Details</h1>
          <p className="mt-1 font-mono text-sm text-cyan-300">{record.id}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>
      </div>

      <dl className="mb-6 grid gap-4 rounded-xl border border-slate-700 bg-slate-900/50 p-5 text-sm shadow-xl sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-400">Date &amp; time</dt>
          <dd className="mt-1 text-slate-100">{new Date(record.recordedAt).toLocaleString("en-IN")}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-400">Recorded on</dt>
          <dd className="mt-1 text-slate-100">{record.createdAt ? new Date(record.createdAt).toLocaleString("en-IN") : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-400">Warehouse</dt>
          <dd className="mt-1 text-slate-100">{record.warehouseName}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-400">Recorded By</dt>
          <dd className="mt-1 text-slate-100">{record.recordedBy || "—"}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-400">Status</dt>
          <dd className={`mt-1 ${record.status === "Approved" ? "text-emerald-300" : "text-amber-300"}`}>{record.status}</dd>
        </div>
        {record.status === "Approved" && (
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Approved By</dt>
            <dd className="mt-1 text-slate-100">
              {record.approvedBy || "—"}
              {record.approvedAt && (
                <span className="block text-xs text-slate-500">{new Date(record.approvedAt).toLocaleString("en-IN")}</span>
              )}
            </dd>
          </div>
        )}
      </dl>

      <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Variation</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3 text-right">System Qty</th>
                <th className="px-4 py-3 text-right">Counted Qty</th>
                <th className="px-4 py-3 text-right">Difference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/80">
              {record.lines.map((line) => {
                const difference = line.countedQuantity - line.systemQuantity;
                return (
                  <tr key={`${line.productId}-${line.variation}-${line.unit}`} className="text-slate-200">
                    <td className="px-4 py-3">{line.productName}</td>
                    <td className="px-4 py-3">{line.category || "—"}</td>
                    <td className="px-4 py-3">{line.variation || "—"}</td>
                    <td className="px-4 py-3">{line.unit || "—"}</td>
                    <td className="px-4 py-3 text-right">{line.systemQuantity}</td>
                    <td className="px-4 py-3 text-right">{line.countedQuantity}</td>
                    <td
                      className={`px-4 py-3 text-right font-medium ${
                        difference === 0 ? "text-slate-400" : difference > 0 ? "text-emerald-300" : "text-red-300"
                      }`}
                    >
                      {formatDifference(difference)}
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
