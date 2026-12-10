import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Save, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

type Props = {
  products: Product[];
  warehouses: Warehouse[];
  stock: StockBalance[];
  defaultRecordedBy: string;
  onBack: () => void;
  onSaved: () => void;
};

const fieldClass =
  "h-10 w-full rounded-md border border-slate-600 bg-slate-950/60 px-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20";

function toLocalDateTimeValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function createClosingId() {
  const year = new Date().getFullYear();
  return `CLS-${year}-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

function buildCountRows(products: Product[], stock: StockBalance[], warehouseId: string): CountRow[] {
  const systemQuantities = new Map<string, number>();
  stock
    .filter((entry) => entry.warehouseId === warehouseId)
    .forEach((entry) => systemQuantities.set(`${entry.productId}|${entry.variation}|${entry.unit}`, entry.quantity));

  const rows = new Map<string, CountRow>();
  const addRow = (productId: string, productName: string, category: string, variation: string, unit: string) => {
    const key = `${productId}|${variation}|${unit}`;
    if (rows.has(key)) return;
    rows.set(key, {
      key,
      productId,
      productName,
      category,
      variation,
      unit,
      systemQuantity: systemQuantities.get(key) ?? 0,
    });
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

function matchesQuery(row: CountRow, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return `${row.productName} ${row.category} ${row.variation}`.toLowerCase().includes(needle);
}

export default function InventoryClosingStockForm({
  products,
  warehouses,
  stock,
  defaultRecordedBy,
  onBack,
  onSaved,
}: Props) {
  const [warehouseId, setWarehouseId] = useState("");
  const [query, setQuery] = useState("");
  const [recordedBy, setRecordedBy] = useState(defaultRecordedBy);
  const [recordedAt, setRecordedAt] = useState(() => toLocalDateTimeValue(new Date()));
  const [closingId] = useState(createClosingId);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const rows = useMemo(
    () => (warehouseId ? buildCountRows(products, stock, warehouseId) : []),
    [products, stock, warehouseId],
  );
  const visibleRows = useMemo(() => rows.filter((row) => matchesQuery(row, query)), [rows, query]);

  const countFor = (row: CountRow) => counts[row.key] ?? String(row.systemQuantity);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const warehouse = warehouses.find((item) => item.id === warehouseId);
    if (!warehouse) return setError("Select a store or warehouse.");
    if (!recordedBy.trim()) return setError("Enter the name of the person who recorded the count.");
    if (!recordedAt) return setError("Select the date and time.");
    if (!rows.length) return setError("This warehouse has no items to count.");

    const lines = rows.map((row) => ({
      productId: row.productId,
      productName: row.productName,
      category: row.category,
      variation: row.variation,
      unit: row.unit,
      systemQuantity: row.systemQuantity,
      countedQuantity: Number(countFor(row)),
    }));
    if (lines.some((line) => !Number.isFinite(line.countedQuantity) || line.countedQuantity < 0)) {
      return setError("Counted quantities must be zero or more.");
    }

    setSaving(true);
    try {
      const response = await inventoryFetch("/api/inventory/closing-stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          closingId,
          warehouseId: warehouse.id,
          warehouseName: warehouse.name,
          recordedBy: recordedBy.trim(),
          recordedAt: new Date(recordedAt).toISOString(),
          lines,
        }),
      });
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
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Add Closing Stock</h1>
          <p className="mt-1 text-sm text-slate-400">Record the counted quantity for each item variation in a warehouse.</p>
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
                  setCounts({});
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
                className={fieldClass}
              />
            </label>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-700 px-4 py-3 sm:px-6">
            <div>
              <h2 className="text-base font-semibold text-white">Counted quantities</h2>
              <p className="text-sm text-slate-400">
                Each variation is listed on its own row. Saved counts stay pending until an admin approves them, then live stock updates.
              </p>
            </div>
            {warehouseId && (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search product, category, variation"
                  aria-label="Search products to count"
                  className="border-slate-600 bg-slate-950/60 pl-9 text-white placeholder:text-slate-500"
                />
              </div>
            )}
          </div>
          {!warehouseId ? (
            <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-6">
              Select a store or warehouse to load its products.
            </p>
          ) : visibleRows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-4 py-3">No.</th>
                    <th className="px-4 py-3">Product name</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Variation</th>
                    <th className="px-4 py-3">Unit</th>
                    <th className="px-4 py-3 text-right">System qty</th>
                    <th className="px-4 py-3 text-right">Counted qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/80">
                  {visibleRows.map((row, index) => (
                    <tr key={row.key} className="text-slate-200">
                      <td className="px-4 py-3 text-slate-400">{index + 1}</td>
                      <td className="px-4 py-3 font-medium text-white">{row.productName}</td>
                      <td className="px-4 py-3">{row.category || "—"}</td>
                      <td className="px-4 py-3">{row.variation}</td>
                      <td className="px-4 py-3">{row.unit}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{row.systemQuantity}</td>
                      <td className="px-4 py-3 text-right">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={countFor(row)}
                          onChange={(event) =>
                            setCounts((current) => ({ ...current, [row.key]: event.target.value }))
                          }
                          aria-label={`Counted quantity for ${row.productName} ${row.variation}`}
                          className={`${fieldClass} ml-auto w-28 text-right`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-6">
              {rows.length ? "No matching products." : "No products to count yet. Add products in Product Master."}
            </p>
          )}
        </div>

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
            disabled={saving || !rows.length}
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
