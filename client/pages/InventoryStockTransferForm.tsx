import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowLeftRight, Plus, Save, Trash2 } from "lucide-react";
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
type TransferRow = { id: string; productId: string; key: string; qty: string };

type Props = {
  warehouses: Warehouse[];
  stock: StockBalance[];
  onBack: () => void;
  onSaved: () => void;
};

const fieldClass =
  "h-10 w-full rounded-md border border-slate-600 bg-slate-950/60 px-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 disabled:opacity-50";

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

export default function InventoryStockTransferForm({ warehouses, stock, onBack, onSaved }: Props) {
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [transferredAt, setTransferredAt] = useState(() => toLocalDateTimeValue(new Date()));
  const [challanNumber, setChallanNumber] = useState("");
  const [rows, setRows] = useState<TransferRow[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const sourceRows = useMemo(
    () => stock.filter((entry) => entry.warehouseId === fromId && entry.quantity > 0),
    [stock, fromId],
  );

  const productOptions = useMemo(() => {
    const products = new Map<string, string>();
    sourceRows.forEach((row) => products.set(row.productId, row.productName));
    return [...products].map(([id, name]) => ({ id, name }));
  }, [sourceRows]);

  const findStockRow = (key: string) => sourceRows.find((row) => rowKey(row) === key);

  const totalQuantity = rows.reduce((sum, row) => sum + toNumber(row.qty), 0);

  function updateRow(id: string, patch: Partial<TransferRow>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function swapLocations() {
    setFromId(toId);
    setToId(fromId);
    setRows([]);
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
    if (!challanNumber.trim()) return setError("Enter the NHAI transfer ID.");

    const lines = rows.flatMap((row) => {
      const stockRow = findStockRow(row.key);
      const quantity = toNumber(row.qty);
      if (!stockRow || quantity <= 0) return [];
      return [{
        productId: stockRow.productId,
        productName: stockRow.productName,
        category: stockRow.category,
        variation: stockRow.variation,
        unit: stockRow.unit,
        cartons: 0,
        extraQuantity: quantity,
        quantityPerCarton: 0,
        gramWeight: 0,
      }];
    });
    if (!lines.length) return setError("Add at least one product with a quantity.");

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
              <select value={fromId} onChange={(event) => { setFromId(event.target.value); setRows([]); }} className={fieldClass} aria-label="Source store or warehouse">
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
            <p className="text-sm text-slate-400">Add a product, choose its variation, and enter the quantity to move.</p>
          </div>
          {!fromId ? (
            <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-6">Select a source location to load its stock.</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Variation</th>
                      <th className="px-4 py-3">Unit</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right"><span className="sr-only">Remove</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/80">
                    {rows.map((row) => {
                      const stockRow = findStockRow(row.key);
                      return (
                        <tr key={row.id} className="text-slate-200">
                          <td className="px-4 py-3">
                            <select
                              value={row.productId}
                              onChange={(event) => updateRow(row.id, { productId: event.target.value, key: "" })}
                              aria-label="Product"
                              className={`${fieldClass} min-w-[180px]`}
                            >
                              <option value="">Select product</option>
                              {productOptions.map((product) => (
                                <option key={product.id} value={product.id}>{product.name}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 text-slate-400">{stockRow?.category || "—"}</td>
                          <td className="px-4 py-3">
                            <select
                              value={row.key}
                              disabled={!row.productId}
                              onChange={(event) => updateRow(row.id, { key: event.target.value })}
                              aria-label="Variation"
                              className={`${fieldClass} min-w-[160px]`}
                            >
                              <option value="">Select variation</option>
                              {sourceRows
                                .filter((entry) => entry.productId === row.productId)
                                .map((entry) => (
                                  <option key={rowKey(entry)} value={rowKey(entry)}>
                                    {entry.variation} (available {entry.quantity})
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 text-slate-400">{stockRow?.unit || "—"}</td>
                          <td className="px-4 py-3 text-right">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={row.qty}
                              onChange={(event) => updateRow(row.id, { qty: event.target.value })}
                              aria-label="Quantity"
                              className={`${fieldClass} w-28 text-right`}
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setRows((current) => current.filter((item) => item.id !== row.id))}
                              aria-label="Remove product row"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-600 text-slate-300 hover:border-red-500/60 hover:text-red-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t border-slate-700 bg-slate-800/70 text-slate-200">
                    <tr>
                      <td colSpan={4} className="px-4 py-3 text-right text-xs uppercase tracking-wide text-slate-400">Total qty</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-cyan-300">{totalQuantity}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="border-t border-slate-700 px-4 py-3 sm:px-6">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!productOptions.length}
                  onClick={() => setRows((current) => [...current, { id: crypto.randomUUID(), productId: "", key: "", qty: "" }])}
                  className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Add Product
                </Button>
              </div>
            </>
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
