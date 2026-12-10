import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, CheckCircle2, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InventoryDateRangePicker, dateRangeKeys, localDateKey } from "@/components/inventory-date-range-picker";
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
type TransferLine = {
  productId: string;
  productName: string;
  category: string;
  variation: string;
  unit: string;
  totalQuantity: number;
  totalWeightKg: number;
};
type TransferRecord = {
  id: string;
  challanNumber: string;
  fromWarehouseId: string;
  fromWarehouseName: string;
  toWarehouseId: string;
  toWarehouseName: string;
  transferredAt: string;
  recordedBy: string;
  status: "Pending" | "Completed";
  totalQuantity: number;
  totalWeightKg: number;
  lines: TransferLine[];
};

type Props = {
  warehouses: Warehouse[];
  stock: StockBalance[];
  onStockChanged: () => void;
};

function formatQuantity(value: number) {
  return Number.isInteger(value) ? String(value) : value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 text-slate-100">{value}</dd>
    </div>
  );
}

export default function InventoryStockTransfer({ warehouses, stock, onStockChanged }: Props) {
  const [records, setRecords] = useState<TransferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingRecord, setEditingRecord] = useState<TransferRecord | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<TransferRecord | null>(null);
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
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

  const visibleRecords = useMemo(() => {
    const { from: fromDate, to: toDate } = dateRangeKeys(dateRange);
    return records.filter((record) => {
      const day = localDateKey(record.transferredAt);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });
  }, [records, dateRange]);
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

  if (adding || editingRecord) {
    const closeForm = () => {
      setAdding(false);
      setEditingRecord(null);
    };
    return (
      <InventoryStockTransferForm
        warehouses={warehouses}
        stock={stock}
        transfer={editingRecord ?? undefined}
        onBack={closeForm}
        onSaved={() => {
          closeForm();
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

      <div className="mb-5 rounded-xl border border-slate-700 bg-slate-900/50 p-4 sm:p-6">
        <div className="max-w-xs space-y-2 text-sm font-medium text-slate-300">
          <span>Date range</span>
          <InventoryDateRangePicker value={dateRange} onChange={setDateRange} />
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
                <tr
                  key={record.id}
                  onClick={() => setSelectedRecord(record)}
                  className="cursor-pointer text-slate-200 hover:bg-slate-800/40"
                >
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
                          onClick={(event) => {
                            event.stopPropagation();
                            handleComplete(record);
                          }}
                          aria-label={`Approve transfer ${record.challanNumber}`}
                          title="Approve"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-600 text-slate-300 hover:border-emerald-500/60 hover:text-emerald-300"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                      )}
                      {record.status === "Pending" && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setEditingRecord(record);
                          }}
                          aria-label={`Edit transfer ${record.challanNumber}`}
                          title="Edit"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-600 text-slate-300 hover:border-cyan-500/60 hover:text-cyan-300"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleDelete(record);
                        }}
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

      <Dialog open={Boolean(selectedRecord)} onOpenChange={(open) => !open && setSelectedRecord(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto border-slate-700 bg-slate-900 text-white">
          {selectedRecord && (
            <>
              <DialogHeader>
                <DialogTitle className="font-mono text-xl">{selectedRecord.challanNumber}</DialogTitle>
                <DialogDescription className="text-slate-400">Full details of this stock transfer.</DialogDescription>
              </DialogHeader>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <DetailItem label="Date & time" value={new Date(selectedRecord.transferredAt).toLocaleString("en-IN")} />
                <DetailItem label="Status" value={selectedRecord.status === "Completed" ? "Approved" : "Pending"} />
                <DetailItem label="From" value={selectedRecord.fromWarehouseName} />
                <DetailItem label="To" value={selectedRecord.toWarehouseName} />
                <DetailItem label="Recorded by" value={selectedRecord.recordedBy || "—"} />
                <DetailItem label="Total qty" value={formatQuantity(selectedRecord.totalQuantity)} />
                <DetailItem label="Total weight (kg)" value={formatQuantity(selectedRecord.totalWeightKg)} />
              </dl>
              <div className="overflow-x-auto rounded-lg border border-slate-700">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Variation</th>
                      <th className="px-3 py-2">Unit</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Weight (kg)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/80">
                    {selectedRecord.lines.map((line, index) => (
                      <tr key={`${line.productId}-${line.variation}-${line.unit}-${index}`} className="text-slate-200">
                        <td className="px-3 py-2">{line.productName}</td>
                        <td className="px-3 py-2">{line.category || "—"}</td>
                        <td className="px-3 py-2">{line.variation || "—"}</td>
                        <td className="px-3 py-2">{line.unit || "—"}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{formatQuantity(line.totalQuantity)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{formatQuantity(line.totalWeightKg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
