import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { ArrowLeftRight, CalendarDays, CheckCircle2, MapPin, Plus, Trash2 } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TablePagination, usePagination } from "@/components/inventory-pagination";
import InventoryStockTransferForm from "@/pages/InventoryStockTransferForm";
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
type TransferRecord = {
  id: string;
  challanNumber: string;
  fromWarehouseId: string;
  fromWarehouseName: string;
  toWarehouseId: string;
  toWarehouseName: string;
  transferredAt: string;
  status: "Pending" | "Completed";
  totalQuantity: number;
  totalWeightKg: number;
  lines: { category: string }[];
};

type Props = {
  warehouses: Warehouse[];
  stock: StockBalance[];
  onStockChanged: () => void;
};

const fieldClass =
  "h-10 w-full rounded-md border border-slate-600 bg-slate-950/60 px-3 text-sm text-white outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20";

function localDateKey(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function formatQuantity(value: number) {
  return Number.isInteger(value) ? String(value) : value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

const rangeCalendarClassNames = {
  root: "p-3 text-white",
  months: "flex",
  month: "space-y-3",
  month_caption: "flex h-8 items-center justify-center",
  caption_label: "text-sm font-medium",
  nav: "absolute inset-x-3 top-3 flex items-center justify-between",
  button_previous:
    "inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-600 text-slate-300 hover:bg-slate-800",
  button_next:
    "inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-600 text-slate-300 hover:bg-slate-800",
  month_grid: "w-full border-collapse",
  weekdays: "flex",
  weekday: "w-9 text-center text-[0.8rem] font-normal text-slate-400",
  week: "mt-2 flex w-full",
  day: "h-9 w-9 p-0 text-center text-sm",
  day_button: "h-9 w-9 rounded-md font-normal hover:bg-slate-800",
  selected: "bg-cyan-600 text-white",
  range_middle: "!bg-cyan-900/60 !text-white",
  today: "font-semibold text-cyan-300",
  outside: "text-slate-600",
  hidden: "invisible",
};

export default function InventoryStockTransfer({ warehouses, stock, onStockChanged }: Props) {
  const [records, setRecords] = useState<TransferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [adding, setAdding] = useState(false);
  const [storeFilter, setStoreFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const isAdmin = localStorage.getItem("userRole") === "admin";

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await inventoryFetch("/api/inventory/stock-transfers");
      if (redirectIfInventorySessionMissing(response)) return;
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setLoadError(data?.error || "Could not load stock transfers.");
        return;
      }
      setRecords(data.data);
    } catch {
      setLoadError("Could not reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const categories = useMemo(
    () => Array.from(new Set(records.flatMap((record) => record.lines.map((line) => line.category).filter(Boolean)))).sort(),
    [records],
  );

  const visibleRecords = useMemo(() => {
    const fromDate = dateRange?.from ? format(dateRange.from, "yyyy-MM-dd") : "";
    const toDate = dateRange?.to ? format(dateRange.to, "yyyy-MM-dd") : "";
    return records.filter((record) => {
      if (storeFilter && record.fromWarehouseId !== storeFilter && record.toWarehouseId !== storeFilter) return false;
      if (categoryFilter && !record.lines.some((line) => line.category === categoryFilter)) return false;
      const day = localDateKey(record.transferredAt);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });
  }, [records, storeFilter, categoryFilter, dateRange]);
  const transferPager = usePagination(visibleRecords);

  async function handleDelete(record: TransferRecord) {
    const message =
      record.status === "Completed"
        ? `Delete transfer ${record.challanNumber}? Its stock will return to the source location.`
        : `Delete transfer ${record.challanNumber}?`;
    if (!window.confirm(message)) return;
    setActionError("");
    try {
      const response = await inventoryFetch(`/api/inventory/stock-transfers/${record.id}`, { method: "DELETE" });
      if (redirectIfInventorySessionMissing(response)) return;
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setActionError(data?.error || "Could not delete stock transfer.");
        return;
      }
      await loadRecords();
      onStockChanged();
    } catch {
      setActionError("Could not reach the server. Try again.");
    }
  }

  async function handleComplete(record: TransferRecord) {
    setActionError("");
    try {
      const response = await inventoryFetch(`/api/inventory/stock-transfers/${record.id}/complete`, { method: "PATCH" });
      if (redirectIfInventorySessionMissing(response)) return;
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setActionError(data?.error || "Could not complete stock transfer.");
        return;
      }
      await loadRecords();
      onStockChanged();
    } catch {
      setActionError("Could not reach the server. Try again.");
    }
  }

  if (adding) {
    return (
      <InventoryStockTransferForm
        warehouses={warehouses}
        stock={stock}
        onBack={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          loadRecords();
          onStockChanged();
        }}
      />
    );
  }

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Inventory movement</p>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Stock Transfer</h1>
          <p className="mt-1 text-sm text-slate-400">Review and record movements between your locations.</p>
        </div>
        <Button type="button" onClick={() => setAdding(true)} className="bg-cyan-600 text-white hover:bg-cyan-500">
          <Plus className="mr-2 h-4 w-4" />
          Transfer Stock
        </Button>
      </div>

      <div className="mb-5 grid gap-4 rounded-xl border border-slate-700 bg-slate-900/50 p-4 sm:grid-cols-3 sm:p-6">
        <label className="space-y-2 text-sm font-medium text-slate-300">
          Store / Warehouse
          <select value={storeFilter} onChange={(event) => setStoreFilter(event.target.value)} className={fieldClass}>
            <option value="">All stores / warehouses</option>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-2 text-sm font-medium text-slate-300">
          Category
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className={fieldClass}>
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
        <div className="space-y-2 text-sm font-medium text-slate-300">
          <span>Date range</span>
          <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
            <PopoverTrigger asChild>
              <button type="button" className={`${fieldClass} flex items-center justify-between text-left`}>
                <span className={dateRange?.from ? "text-white" : "text-slate-500"}>
                  {dateRange?.from
                    ? `${format(dateRange.from, "dd MMM yyyy")} - ${dateRange.to ? format(dateRange.to, "dd MMM yyyy") : "select end"}`
                    : "All dates"}
                </span>
                <CalendarDays className="h-4 w-4 text-slate-400" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto border-slate-700 bg-slate-900 p-0 text-white">
              <Calendar
                mode="range"
                selected={dateRange}
                onSelect={setDateRange}
                numberOfMonths={1}
                defaultMonth={dateRange?.from}
                classNames={rangeCalendarClassNames}
              />
              <div className="flex justify-between border-t border-slate-700 px-3 py-2">
                <button type="button" onClick={() => setDateRange(undefined)} className="text-sm text-slate-400 hover:text-white">
                  Clear
                </button>
                <button type="button" onClick={() => setDatePickerOpen(false)} className="text-sm font-medium text-cyan-300 hover:text-cyan-200">
                  Done
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {(loadError || actionError) && (
        <p role="alert" className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {loadError || actionError}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Date / Transfer ID</th>
                <th className="px-4 py-3">From</th>
                <th className="px-4 py-3">To</th>
                <th className="px-4 py-3 text-right">Total qty</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/80">
              {transferPager.pageItems.map((record) => (
                <tr key={record.id} className="text-slate-200">
                  <td className="px-4 py-3">
                    <p>{new Date(record.transferredAt).toLocaleString("en-IN")}</p>
                    <p className="font-mono text-base font-bold text-white">{record.challanNumber}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-slate-500" />{record.fromWarehouseName}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-slate-500" />{record.toWarehouseName}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-cyan-300">{formatQuantity(record.totalQuantity)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        record.status === "Completed" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {record.status === "Completed" ? "Approved" : "Pending"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      {record.status === "Pending" && isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleComplete(record)}
                          aria-label={`Approve transfer ${record.challanNumber}`}
                          title="Approve"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-600 text-slate-300 hover:border-emerald-500/60 hover:text-emerald-300"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(record)}
                        aria-label={`Delete transfer ${record.challanNumber}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-600 text-slate-300 hover:border-red-500/60 hover:text-red-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination pager={transferPager} />
        {!loading && !visibleRecords.length && (
          <div className="px-4 py-12 text-center text-slate-500">
            <ArrowLeftRight className="mx-auto mb-3 h-8 w-8 text-slate-500" />
            <p className="font-medium text-slate-300">{records.length ? "No transfers match these filters" : "No stock transfers yet"}</p>
            <p className="mt-1 text-sm">{records.length ? "Change the filters to see more." : "Record a transfer to move stock between locations."}</p>
          </div>
        )}
        {loading && <p className="px-4 py-12 text-center text-sm text-slate-500">Loading stock transfers...</p>}
      </div>
    </section>
  );
}
