import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowLeftRight, CheckCircle2, FileSpreadsheet, FileText, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { InventoryDateRangePicker, dateRangeKeys, localDateKey } from "@/components/inventory-date-range-picker";
import { TablePagination, usePagination } from "@/components/inventory-pagination";
import InventoryStockTransferForm from "@/pages/InventoryStockTransferForm";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";
import { exportExcel, exportPdf, type ExportTable } from "@/lib/inventory-export";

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
  createdAt?: string;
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
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const isAdmin = localStorage.getItem("userRole") === "admin";
  const selectedRecord = records.find((record) => record.id === selectedRecordId) ?? null;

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

  const transferDate = (record: TransferRecord) => new Date(record.transferredAt).toLocaleString("en-IN");
  const transferStatus = (record: TransferRecord) => (record.status === "Completed" ? "Approved" : "Pending");

  const exportAllExcel = () => exportExcel("stock-transfers", [{
    name: "Stock Transfer",
    table: {
      headers: ["Transfer ID", "Date", "From", "To", "Status", "Recorded by", "Product", "Category", "Variation", "Unit", "Qty", "Weight (kg)"],
      rows: visibleRecords.flatMap((record) => record.lines.map((line) => [
        record.challanNumber,
        transferDate(record),
        record.fromWarehouseName,
        record.toWarehouseName,
        transferStatus(record),
        record.recordedBy || "-",
        line.productName,
        line.category || "-",
        line.variation || "-",
        line.unit || "-",
        formatQuantity(line.totalQuantity),
        formatQuantity(line.totalWeightKg),
      ])),
    },
  }]);

  const exportAllPdf = () => exportPdf({
    filename: "stock-transfers",
    title: "Stock Transfers",
    table: {
      headers: ["Transfer ID", "Date", "From", "To", "Total qty", "Status"],
      rows: visibleRecords.map((record) => [
        record.challanNumber,
        transferDate(record),
        record.fromWarehouseName,
        record.toWarehouseName,
        formatQuantity(record.totalQuantity),
        transferStatus(record),
      ]),
    },
  });

  const exportTransferPdf = (record: TransferRecord) => exportPdf({
    filename: `stock-transfer-${record.challanNumber}`,
    title: `Stock Transfer ${record.challanNumber}`,
    meta: [
      `Date: ${transferDate(record)}`,
      `From: ${record.fromWarehouseName}`,
      `To: ${record.toWarehouseName}`,
      `Status: ${transferStatus(record)}`,
      `Recorded by: ${record.recordedBy || "-"}`,
    ],
    table: {
      headers: ["Product", "Category", "Variation", "Unit", "Qty", "Weight (kg)"],
      rows: record.lines.map((line) => [
        line.productName,
        line.category || "-",
        line.variation || "-",
        line.unit || "-",
        formatQuantity(line.totalQuantity),
        formatQuantity(line.totalWeightKg),
      ]),
    },
  });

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
      setSelectedRecordId(null);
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

  if (selectedRecord) {
    const isPending = selectedRecord.status === "Pending";
    return (
      <section>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
          <div className="flex items-center gap-3">
            <Button type="button" variant="ghost" size="icon" onClick={() => setSelectedRecordId(null)} className="text-slate-300 hover:bg-slate-800 hover:text-white" aria-label="Back to stock transfers">
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Stock transfer</p>
              <h1 className="mt-1 font-mono text-2xl font-bold text-white sm:text-3xl">{selectedRecord.challanNumber}</h1>
              <p className="mt-1 text-sm text-slate-400">{new Date(selectedRecord.transferredAt).toLocaleString("en-IN")}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => exportTransferPdf(selectedRecord)} className="border-cyan-900/70 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/70 hover:text-white">
              <FileText className="mr-2 h-4 w-4" /> PDF
            </Button>
            {isPending && isAdmin && (
              <Button type="button" variant="outline" onClick={() => handleComplete(selectedRecord)} className="border-emerald-900/70 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/70 hover:text-white">
                <CheckCircle2 className="mr-2 h-4 w-4" /> Approve
              </Button>
            )}
            {isPending && (
              <Button type="button" variant="outline" onClick={() => setEditingRecord(selectedRecord)} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white">
                <Pencil className="mr-2 h-4 w-4" /> Edit
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => handleDelete(selectedRecord)} className="border-red-900/70 bg-red-950/40 text-red-300 hover:bg-red-900/70 hover:text-white">
              <Trash2 className="mr-2 h-4 w-4" /> Delete
            </Button>
          </div>
        </div>

        {actionError && (
          <p role="alert" className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {actionError}
          </p>
        )}

        <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-5">
          <h2 className="mb-4 font-semibold text-white">Transfer details</h2>
          <dl className="grid grid-cols-2 gap-4 text-sm md:grid-cols-3">
            <DetailItem label="Transfer ID" value={selectedRecord.challanNumber} />
            <DetailItem label="Status" value={isPending ? "Pending" : "Approved"} />
            <DetailItem label="From" value={selectedRecord.fromWarehouseName} />
            <DetailItem label="To" value={selectedRecord.toWarehouseName} />
            <DetailItem label="Recorded by" value={selectedRecord.recordedBy || "—"} />
            <DetailItem label="Date & time" value={new Date(selectedRecord.transferredAt).toLocaleString("en-IN")} />
            <DetailItem label="Recorded on" value={selectedRecord.createdAt ? new Date(selectedRecord.createdAt).toLocaleString("en-IN") : "—"} />
          </dl>
        </div>

        <div className="mt-5 overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50">
          <div className="border-b border-slate-700 px-5 py-4"><h2 className="font-semibold text-white">Items</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Variation</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Weight (kg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/80">
                {selectedRecord.lines.map((line, index) => (
                  <tr key={`${line.productId}-${line.variation}-${line.unit}-${index}`} className="text-slate-200">
                    <td className="px-4 py-3 font-medium text-white">{line.productName}</td>
                    <td className="px-4 py-3">{line.category || "—"}</td>
                    <td className="px-4 py-3">{line.variation || "—"}</td>
                    <td className="px-4 py-3">{line.unit || "—"}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatQuantity(line.totalQuantity)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatQuantity(line.totalWeightKg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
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
        <div className="flex flex-wrap gap-2">
          {visibleRecords.length > 0 && (
            <>
              <Button type="button" variant="outline" onClick={exportAllExcel} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white">
                <FileSpreadsheet className="mr-2 h-4 w-4" /> Export Excel
              </Button>
              <Button type="button" variant="outline" onClick={exportAllPdf} className="border-cyan-900/70 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/70 hover:text-white">
                <FileText className="mr-2 h-4 w-4" /> Download PDF
              </Button>
            </>
          )}
          <Button type="button" onClick={() => setAdding(true)} className="bg-cyan-600 text-white hover:bg-cyan-500">
            <Plus className="mr-2 h-4 w-4" />
            Transfer Stock
          </Button>
        </div>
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
                  onClick={() => setSelectedRecordId(record.id)}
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
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          exportTransferPdf(record);
                        }}
                        aria-label={`Download PDF for transfer ${record.challanNumber}`}
                        title="Download PDF"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-600 text-cyan-300 hover:border-cyan-500/60 hover:text-cyan-200"
                      >
                        <FileText className="h-4 w-4" />
                      </button>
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
    </section>
  );
}
