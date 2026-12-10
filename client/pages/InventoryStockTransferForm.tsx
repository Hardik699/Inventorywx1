import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowLeftRight, Plus, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

type EditableTransfer = {
  id: string;
  challanNumber: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  transferredAt: string;
  lines: { productId: string; variation: string; unit: string; totalQuantity: number }[];
};

type Props = {
  warehouses: Warehouse[];
  stock: StockBalance[];
  transfer?: EditableTransfer;
  onBack: () => void;
  onSaved: () => void;
};

const fieldClass =
  "h-10 w-full rounded-md border border-slate-600 bg-slate-950/60 px-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 disabled:opacity-50";
const inputClass =
  "border-slate-600 bg-slate-950/60 text-white placeholder:text-slate-500";
const selectClass =
  "h-10 w-full border-slate-600 bg-slate-950/60 text-white focus:ring-cyan-500/20";
const rowGridClass =
  "grid grid-cols-[2fr_1.2fr_1.4fr_0.8fr_0.9fr_2.5rem] items-center gap-2";

function toLocalDateTimeValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function rowKey(row: Pick<StockBalance, "productId" | "variation" | "unit">) {
  return `${row.productId}|${row.variation}|${row.unit}`;
}

function toNumber(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export default function InventoryStockTransferForm({ warehouses, stock, transfer, onBack, onSaved }: Props) {
  const [fromId, setFromId] = useState(() => transfer?.fromWarehouseId ?? (warehouses.length === 1 ? warehouses[0].id : ""));
  const [toId, setToId] = useState(() => transfer?.toWarehouseId ?? "");
  const [transferredAt, setTransferredAt] = useState(() =>
    toLocalDateTimeValue(transfer ? new Date(transfer.transferredAt) : new Date()),
  );
  const [challanNumber, setChallanNumber] = useState(() => transfer?.challanNumber ?? "");
  const [rows, setRows] = useState<TransferRow[]>(() =>
    (transfer?.lines ?? []).map((line) => ({
      id: crypto.randomUUID(),
      productId: line.productId,
      key: rowKey(line),
      qty: String(line.totalQuantity),
    })),
  );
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
    if (!challanNumber.trim()) return setError("Enter the transfer ID.");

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
      const response = await inventoryFetch(
        transfer ? `/api/inventory/stock-transfers/${transfer.id}` : "/api/inventory/stock-transfers",
        {
          method: transfer ? "PUT" : "POST",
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
        },
      );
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
              <select
                value={fromId}
                onChange={(event) => {
                  setFromId(event.target.value);
                  if (event.target.value === toId) setToId("");
                  setRows([]);
                }}
                className={fieldClass}
                aria-label="Source store or warehouse"
              >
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
                {warehouses
                  .filter((warehouse) => warehouse.id !== fromId)
                  .map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
                  ))}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-300">
              Transfer date & time *
              <input type="datetime-local" value={transferredAt} onChange={(event) => setTransferredAt(event.target.value)} className={fieldClass} />
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-300">
              Transfer ID *
              <input value={challanNumber} onChange={(event) => setChallanNumber(event.target.value)} placeholder="Enter transfer ID" className={fieldClass} />
            </label>
          </div>
        </div>

        <section className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-lg backdrop-blur-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-4">
            <div>
              <h2 className="font-semibold text-white">Products to transfer</h2>
              <p className="mt-1 text-xs text-slate-400">Add a product, choose its variation, and enter the quantity to move.</p>
            </div>
            <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">{rows.length} rows</span>
          </div>

          {!fromId ? (
            <p className="py-10 text-center text-sm text-slate-500">Select a source location to load its stock.</p>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[860px]">
                <div className={`${rowGridClass} px-2 pb-2 text-xs font-medium uppercase tracking-wide text-slate-400`}>
                  <span>Product</span><span>Category</span><span>Variation</span><span>Unit</span><span>Qty</span><span />
                </div>
                <div className="space-y-2">
                  {rows.map((row) => {
                    const stockRow = findStockRow(row.key);
                    return (
                      <div key={row.id} className={`${rowGridClass} rounded-lg border border-slate-700 bg-slate-950/30 p-2`}>
                        <Select
                          value={row.productId}
                          onValueChange={(value) => updateRow(row.id, { productId: value, key: "" })}
                        >
                          <SelectTrigger aria-label="Product" className={selectClass}>
                            <SelectValue placeholder="Select product" />
                          </SelectTrigger>
                          <SelectContent className="border-slate-700 bg-slate-900 text-white">
                            {productOptions.map((product) => (
                              <SelectItem key={product.id} value={product.id}>{product.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input readOnly value={stockRow?.category || "—"} className="border-slate-700 bg-slate-900/70 text-slate-300" aria-label="Product category" />
                        <Select
                          value={row.key}
                          onValueChange={(value) => updateRow(row.id, { key: value })}
                          disabled={!row.productId}
                        >
                          <SelectTrigger aria-label="Product variation" className={selectClass}>
                            <SelectValue placeholder={row.productId ? "Select variation" : "Select product"} />
                          </SelectTrigger>
                          <SelectContent className="border-slate-700 bg-slate-900 text-white">
                            {sourceRows
                              .filter((entry) => entry.productId === row.productId)
                              .map((entry) => (
                                <SelectItem key={rowKey(entry)} value={rowKey(entry)}>
                                  {entry.variation} (available {entry.quantity})
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                        <Input readOnly value={stockRow?.unit || "—"} className="border-slate-700 bg-slate-900/70 text-slate-300" aria-label="Unit" />
                        <Input
                          type="number"
                          min={0}
                          step="any"
                          value={row.qty}
                          onChange={(event) => updateRow(row.id, { qty: event.target.value })}
                          aria-label="Quantity"
                          className={inputClass}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setRows((current) => current.filter((item) => item.id !== row.id))}
                          className="h-10 w-10 text-slate-400 hover:bg-red-950/50 hover:text-red-300"
                          aria-label="Remove product row"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {fromId && (
            <div className="mt-4 flex flex-col gap-3 border-t border-slate-700 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="outline"
                disabled={!productOptions.length}
                onClick={() => setRows((current) => [...current, { id: crypto.randomUUID(), productId: "", key: "", qty: "" }])}
                className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
              >
                <Plus className="mr-2 h-4 w-4" /> Add Product
              </Button>
              <p className="text-right text-base font-semibold text-white">Total qty: {totalQuantity}</p>
            </div>
          )}
        </section>

        {error && (
          <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
        )}

        <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={onBack} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white">
            Cancel
          </Button>
          <Button type="submit" disabled={saving || !sourceRows.length} className="bg-cyan-500 text-slate-950 hover:bg-cyan-400">
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving..." : transfer ? "Update transfer" : "Save transfer"}
          </Button>
        </div>
      </form>
    </section>
  );
}
