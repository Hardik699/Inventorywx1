import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Plus, Save, X } from "lucide-react";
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

type Product = {
  id: string;
  name: string;
  category: string;
  variations: { id: string; preset: string; unit: string; price: string }[];
};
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
type CountRow = {
  key: string;
  productId: string;
  productName: string;
  category: string;
  variation: string;
  unit: string;
  systemQuantity: number;
};
type CountEntry = { id: string; productId: string; key: string; qty: string };
type ExistingClosing = {
  id: string;
  warehouseId: string;
  recordedBy: string;
  recordedAt: string;
  lines: { productId: string; variation: string; unit: string; countedQuantity: number }[];
};

type Props = {
  products: Product[];
  warehouses: Warehouse[];
  stock: StockBalance[];
  defaultRecordedBy: string;
  existing?: ExistingClosing;
  onBack: () => void;
  onSaved: () => void;
};

const fieldClass =
  "h-10 w-full rounded-md border border-slate-600 bg-slate-950/60 px-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20";
const inputClass = "border-slate-600 bg-slate-950/60 text-white placeholder:text-slate-500";
const selectClass = "h-10 w-full border-slate-600 bg-slate-950/60 text-white focus:ring-cyan-500/20";
const rowGridClass = "grid grid-cols-[2fr_1.2fr_1.4fr_0.8fr_0.9fr_2.5rem] items-center gap-2";

function toLocalDateTimeValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function createClosingId() {
  const year = new Date().getFullYear();
  return `CLS-${year}-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

function countKey(row: Pick<CountRow, "productId" | "variation" | "unit">) {
  return `${row.productId}|${row.variation}|${row.unit}`;
}

function buildCountRows(products: Product[], stock: StockBalance[], warehouseId: string): CountRow[] {
  const systemQuantities = new Map<string, number>();
  stock
    .filter((entry) => entry.warehouseId === warehouseId)
    .forEach((entry) => systemQuantities.set(countKey(entry), entry.quantity));

  const rows = new Map<string, CountRow>();
  const addRow = (productId: string, productName: string, category: string, variation: string, unit: string) => {
    const row = { productId, productName, category, variation, unit };
    const key = countKey(row);
    if (rows.has(key)) return;
    rows.set(key, { ...row, key, systemQuantity: systemQuantities.get(key) ?? 0 });
  };

  products.forEach((product) => {
    const variations = product.variations.length ? product.variations : [{ id: "", preset: "—", unit: "—", price: "" }];
    variations.forEach((variation) => addRow(product.id, product.name, product.category, variation.preset, variation.unit));
  });
  stock
    .filter((entry) => entry.warehouseId === warehouseId)
    .forEach((entry) => addRow(entry.productId, entry.productName, entry.category, entry.variation, entry.unit));

  return [...rows.values()];
}

export default function InventoryClosingStockForm({
  products,
  warehouses,
  stock,
  defaultRecordedBy,
  existing,
  onBack,
  onSaved,
}: Props) {
  const [warehouseId, setWarehouseId] = useState(existing?.warehouseId ?? "");
  const [recordedBy, setRecordedBy] = useState(existing?.recordedBy ?? defaultRecordedBy);
  const [recordedAt, setRecordedAt] = useState(() =>
    toLocalDateTimeValue(existing ? new Date(existing.recordedAt) : new Date()),
  );
  const [closingId] = useState(() => existing?.id ?? createClosingId());
  const [entries, setEntries] = useState<CountEntry[]>(() =>
    (existing?.lines ?? []).map((line) => ({
      id: crypto.randomUUID(),
      productId: line.productId,
      key: countKey(line),
      qty: String(line.countedQuantity),
    })),
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const countRows = useMemo(
    () => (warehouseId ? buildCountRows(products, stock, warehouseId) : []),
    [products, stock, warehouseId],
  );

  const productOptions = useMemo(() => {
    const byId = new Map<string, string>();
    countRows.forEach((row) => byId.set(row.productId, row.productName));
    return [...byId].map(([id, name]) => ({ id, name }));
  }, [countRows]);

  const findCountRow = (key: string) => countRows.find((row) => row.key === key);

  function updateEntry(id: string, patch: Partial<CountEntry>) {
    setEntries((current) => current.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const warehouse = warehouses.find((item) => item.id === warehouseId);
    if (!warehouse) return setError("Select a store or warehouse.");
    if (!recordedBy.trim()) return setError("Enter the name of the person who recorded the count.");
    if (!recordedAt) return setError("Select the date and time.");
    if (!entries.length) return setError("Add at least one product to count.");

    const seen = new Set<string>();
    const lines = [];
    for (const entry of entries) {
      const row = findCountRow(entry.key);
      if (!row) return setError("Select a variation for every product row.");
      if (seen.has(row.key)) return setError(`${row.productName} ${row.variation} is added more than once.`);
      seen.add(row.key);
      const countedQuantity = Number(entry.qty);
      if (entry.qty.trim() === "" || !Number.isFinite(countedQuantity) || countedQuantity < 0) {
        return setError("Enter a counted quantity of zero or more for every product row.");
      }
      lines.push({
        productId: row.productId,
        productName: row.productName,
        category: row.category,
        variation: row.variation,
        unit: row.unit,
        systemQuantity: row.systemQuantity,
        countedQuantity,
      });
    }

    setSaving(true);
    try {
      const response = await inventoryFetch(
        existing ? `/api/inventory/closing-stock/${encodeURIComponent(existing.id)}` : "/api/inventory/closing-stock",
        {
          method: existing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            closingId,
            warehouseId: warehouse.id,
            warehouseName: warehouse.name,
            recordedBy: recordedBy.trim(),
            recordedAt: new Date(recordedAt).toISOString(),
            lines,
          }),
        },
      );
      if (redirectIfInventorySessionMissing(response)) return;
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setError(data?.error || "Could not save closing stock.");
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
        Back to Closing Stock
      </button>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Inventory count</p>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">{existing ? "Edit Closing Stock" : "Add Closing Stock"}</h1>
          <p className="mt-1 text-sm text-slate-400">Record the counted quantity for each product in a warehouse.</p>
        </div>
        <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">Closing stock ID</p>
          <p className="font-mono text-sm text-white">{closingId}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-4 rounded-xl border border-slate-700 bg-slate-900/50 p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium text-slate-300">
              Store / Warehouse *
              <select
                value={warehouseId}
                onChange={(event) => {
                  setWarehouseId(event.target.value);
                  setEntries([]);
                }}
                className={fieldClass}
                aria-label="Store or warehouse"
              >
                <option value="">Select store/warehouse</option>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-300">
              Recorded by *
              <input
                value={recordedBy}
                onChange={(event) => setRecordedBy(event.target.value)}
                placeholder="Enter the person's name"
                className={fieldClass}
              />
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-300">
              Date & time *
              <input
                type="datetime-local"
                value={recordedAt}
                onChange={(event) => setRecordedAt(event.target.value)}
                className={`${fieldClass} [color-scheme:dark]`}
              />
            </label>
          </div>
        </div>

        <section className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-lg backdrop-blur-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-4">
            <div>
              <h2 className="font-semibold text-white">Counted quantities</h2>
              <p className="mt-1 text-xs text-slate-400">
                Add a product, choose its variation, and enter the counted quantity. Saved counts stay pending until an admin approves them.
              </p>
            </div>
            <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">{entries.length} rows</span>
          </div>

          {!warehouseId ? (
            <p className="py-10 text-center text-sm text-slate-500">Select a store or warehouse to load its products.</p>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[760px]">
                <div className={`${rowGridClass} px-2 pb-2 text-xs font-medium uppercase tracking-wide text-slate-400`}>
                  <span>Item</span><span>Category</span><span>Variation</span><span>Unit</span><span>Counted qty</span><span />
                </div>
                {entries.length ? (
                  <div className="space-y-2">
                    {entries.map((entry) => {
                      const countRow = findCountRow(entry.key);
                      const variationOptions = countRows.filter((row) => row.productId === entry.productId);
                      const productRow = countRow ?? variationOptions[0];
                      const sharedUnit = new Set(variationOptions.map((row) => row.unit)).size === 1 ? variationOptions[0]?.unit : undefined;
                      return (
                        <div key={entry.id} className={`${rowGridClass} rounded-lg border border-slate-700 bg-slate-950/30 p-2`}>
                          <Select
                            value={entry.productId}
                            onValueChange={(value) => {
                              const options = countRows.filter((row) => row.productId === value);
                              updateEntry(entry.id, { productId: value, key: options.length === 1 ? options[0].key : "" });
                            }}
                          >
                            <SelectTrigger aria-label="Item" className={selectClass}>
                              <SelectValue placeholder="Select item" />
                            </SelectTrigger>
                            <SelectContent className="border-slate-700 bg-slate-900 text-white">
                              {productOptions.map((product) => (
                                <SelectItem key={product.id} value={product.id}>{product.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Input readOnly value={productRow?.category || "—"} className="border-slate-700 bg-slate-900/70 text-slate-300" aria-label="Category" />
                          <Select
                            value={entry.key}
                            onValueChange={(value) => updateEntry(entry.id, { key: value })}
                            disabled={!entry.productId}
                          >
                            <SelectTrigger aria-label="Variation" className={selectClass}>
                              <SelectValue placeholder={entry.productId ? "Select variation" : "Select item"} />
                            </SelectTrigger>
                            <SelectContent className="border-slate-700 bg-slate-900 text-white">
                              {variationOptions.map((row) => (
                                <SelectItem key={row.key} value={row.key}>{row.variation}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Input readOnly value={countRow?.unit || sharedUnit || "—"} className="border-slate-700 bg-slate-900/70 text-slate-300" aria-label="Unit" />
                          <Input
                            type="number"
                            min={0}
                            step="any"
                            value={entry.qty}
                            onChange={(event) => updateEntry(entry.id, { qty: event.target.value })}
                            aria-label="Counted quantity"
                            className={inputClass}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setEntries((current) => current.filter((item) => item.id !== entry.id))}
                            className="h-10 w-10 text-slate-400 hover:bg-red-950/50 hover:text-red-300"
                            aria-label="Remove product row"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-slate-700 py-8 text-center text-sm text-slate-500">
                    No products added yet. Click Add Product to start counting.
                  </p>
                )}
              </div>
            </div>
          )}

          {warehouseId && (
            <div className="mt-4 flex flex-col gap-3 border-t border-slate-700 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="outline"
                disabled={!productOptions.length}
                onClick={() => setEntries((current) => [...current, { id: crypto.randomUUID(), productId: "", key: "", qty: "" }])}
                className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
              >
                <Plus className="mr-2 h-4 w-4" /> Add Product
              </Button>
              {!productOptions.length && (
                <p className="text-sm text-slate-500">No products to count yet. Add products in Product Master.</p>
              )}
            </div>
          )}
        </section>

        {error && (
          <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
            className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={saving || !entries.length}
            className="bg-cyan-600 text-white hover:bg-cyan-500"
          >
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving..." : "Save closing stock"}
          </Button>
        </div>
      </form>
    </section>
  );
}
