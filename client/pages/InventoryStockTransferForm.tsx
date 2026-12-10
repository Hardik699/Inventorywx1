import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowLeftRight, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";

type Warehouse = { id: string; name: string; address: string };
type StockBalance = {
  productId: string;
  productName: string;
  category: string;
  warehouseId: string;
  warehouseName: string;
  variation: string;
  unit: string;
  quantity: number;
};
type LineInput = { cartons: string; extraQuantity: string; quantityPerCarton: string; gramWeight: string };

type Props = {
  warehouses: Warehouse[];
  stock: StockBalance[];
  onBack: () => void;
  onSaved: () => void;
};

const fieldClass =
  "h-10 w-full rounded-md border border-slate-600 bg-slate-950/60 px-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20";
const cellInputClass = `${fieldClass} w-24 text-right`;

function toLocalDateTimeValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function rowKey(row: StockBalance) {
  return `${row.productId}|${row.variation}|${row.unit}`;
}

function toNumber(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function lineTotals(input: LineInput | undefined) {
  const totalQuantity = toNumber(input?.cartons ?? "") * toNumber(input?.quantityPerCarton ?? "") + toNumber(input?.extraQuantity ?? "");
  const totalWeightKg = (totalQuantity * toNumber(input?.gramWeight ?? "")) / 1000;
  return { totalQuantity, totalWeightKg };
}

export default function InventoryStockTransferForm({ warehouses, stock, onBack, onSaved }: Props) {
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [transferredAt, setTransferredAt] = useState(() => toLocalDateTimeValue(new Date()));
  const [challanNumber, setChallanNumber] = useState("");
  const [inputs, setInputs] = useState<Record<string, LineInput>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const sourceRows = useMemo(
    () => stock.filter((entry) => entry.warehouseId === fromId && entry.quantity > 0),
    [stock, fromId],
  );

  const updateInput = (row: StockBalance, field: keyof LineInput, value: string) => {
    setInputs((current) => {
      const key = rowKey(row);
      const existing = current[key] ?? { cartons: "", extraQuantity: "", quantityPerCarton: "", gramWeight: "" };
      return { ...current, [key]: { ...existing, [field]: value } };
    });
  };

  const grandTotals = sourceRows.reduce(
    (sum, row) => {
      const totals = lineTotals(inputs[rowKey(row)]);
      return { totalQuantity: sum.totalQuantity + totals.totalQuantity, totalWeightKg: sum.totalWeightKg + totals.totalWeightKg };
    },
    { totalQuantity: 0, totalWeightKg: 0 },
  );

  function swapLocations() {
    setFromId(toId);
    setToId(fromId);
    setInputs({});
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const from = warehouses.find((item) => item.id === fromId);
    const to = warehouses.find((item) => item.id === toId);
    if (!from) return setError("Select a source store or warehouse.");
    if (!to) return setError("Select a destination store or warehouse.");
    if (from.id === to.id) return setError("Choose different source and destination locations.");
    if (!transferredAt) return setError("Select the transfer date and time.");
    if (!challanNumber.trim()) return setError("Enter the challan number.");

    const lines = sourceRows.flatMap((row) => {
      const input = inputs[rowKey(row)];
      const totals = lineTotals(input);
      if (totals.totalQuantity <= 0) return [];
      return [{
        productId: row.productId,
        productName: row.productName,
        category: row.category,
        variation: row.variation,
        unit: row.unit,
        cartons: toNumber(input.cartons),
        extraQuantity: toNumber(input.extraQuantity),
        quantityPerCarton: toNumber(input.quantityPerCarton),
        gramWeight: toNumber(input.gramWeight),
      }];
    });
    if (!lines.length) return setError("Enter a quantity for at least one product.");

    setSaving(true);
    try {
      const response = await inventoryFetch("/api/inventory/stock-transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challanNumber: challanNumber.trim(),
          fromWarehouseId: from.id,
          fromWarehouseName: from.name,
          toWarehouseId: to.id,
          toWarehouseName: to.name,
          transferredAt: new Date(transferredAt).toISOString(),
          lines,
        }),
      });
      if (redirectIfInventorySessionMissing(response)) return;
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setError(data?.error || "Could not save stock transfer.");
        return;
      }
      onSaved();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Stock Transfer
      </button>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-4 rounded-xl border border-slate-700 bg-slate-900/50 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">Transfer details</h2>
              <p className="text-sm text-slate-400">Select different source and destination locations.</p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={swapLocations}
              aria-label="Swap source and destination"
              className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium text-slate-300">
              From *
              <select value={fromId} onChange={(event) => { setFromId(event.target.value); setInputs({}); }} className={fieldClass} aria-label="Source store or warehouse">
                <option value="">Select source store/warehouse</option>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
                ))}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-300">
              To *
              <select value={toId} onChange={(event) => setToId(event.target.value)} className={fieldClass} aria-label="Destination store or warehouse">
                <option value="">Select destination store/warehouse</option>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
                ))}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-300">
              Transfer date & time *
              <input type="datetime-local" value={transferredAt} onChange={(event) => setTransferredAt(event.target.value)} className={fieldClass} />
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-300">
              NHAI transfer ID *
              <input value={challanNumber} onChange={(event) => setChallanNumber(event.target.value)} placeholder="Enter NHAI transfer ID" className={fieldClass} />
            </label>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
          <div className="border-b border-slate-700 px-4 py-3 sm:px-6">
            <h2 className="text-base font-semibold text-white">Products to transfer</h2>
            <p className="text-sm text-slate-400">Enter cartons and extra quantity. Totals are calculated from quantity per carton and gram weight.</p>
          </div>
          {!fromId ? (
            <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-6">Select a source location to load its stock.</p>
          ) : sourceRows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Product / variation</th>
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3 text-right">Qty / carton</th>
                    <th className="px-4 py-3 text-right">Cartons</th>
                    <th className="px-4 py-3 text-right">Extra qty</th>
                    <th className="px-4 py-3 text-right">Gram weight</th>
                    <th className="px-4 py-3 text-right">Total qty</th>
                    <th className="px-4 py-3 text-right">Total weight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/80">
                  {sourceRows.map((row) => {
                    const input = inputs[rowKey(row)];
                    const totals = lineTotals(input);
                    return (
                      <tr key={rowKey(row)} className="text-slate-200">
                        <td className="px-4 py-3">
                          <p className="font-medium text-white">{row.productName}</p>
                          <p className="text-xs text-slate-400">{row.variation} · {row.unit}</p>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{row.quantity}</td>
                        <td className="px-4 py-3 text-right">
                          <input type="number" min={0} step="any" value={input?.quantityPerCarton ?? ""} onChange={(e) => updateInput(row, "quantityPerCarton", e.target.value)} aria-label={`Quantity per carton for ${row.productName} ${row.variation}`} className={cellInputClass} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <input type="number" min={0} step="any" value={input?.cartons ?? ""} onChange={(e) => updateInput(row, "cartons", e.target.value)} aria-label={`Cartons for ${row.productName} ${row.variation}`} className={cellInputClass} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <input type="number" min={0} step="any" value={input?.extraQuantity ?? ""} onChange={(e) => updateInput(row, "extraQuantity", e.target.value)} aria-label={`Extra quantity for ${row.productName} ${row.variation}`} className={cellInputClass} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <input type="number" min={0} step="any" value={input?.gramWeight ?? ""} onChange={(e) => updateInput(row, "gramWeight", e.target.value)} aria-label={`Gram weight for ${row.productName} ${row.variation}`} className={cellInputClass} />
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-cyan-300">{totals.totalQuantity}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{totals.totalWeightKg.toFixed(3)} kg</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t border-slate-700 bg-slate-800/70 text-slate-200">
                  <tr>
                    <td colSpan={6} className="px-4 py-3 text-right text-xs uppercase tracking-wide text-slate-400">Totals</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-cyan-300">{grandTotals.totalQuantity}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{grandTotals.totalWeightKg.toFixed(3)} kg</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-6">No stock available at this location.</p>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onBack} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white">
            Cancel
          </Button>
          <Button type="submit" disabled={saving || !sourceRows.length} className="bg-cyan-600 text-white hover:bg-cyan-500">
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving..." : "Save transfer"}
          </Button>
        </div>
      </form>
    </section>
  );
}
