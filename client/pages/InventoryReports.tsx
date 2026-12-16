import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, BarChart3, Download, FileSpreadsheet, FileText, ShoppingCart, Store, Tags, Warehouse as WarehouseIcon } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InventoryDateRangePicker, dateRangeKeys, localDateKey } from "@/components/inventory-date-range-picker";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";
import { exportExcel, exportPdf, formatAmountForExport, formatQuantityForExport, type ExportTable } from "@/lib/inventory-export";

type ReportKind = "purchases" | "category" | "vendor" | "warehouse";

type PurchaseLine = {
  productId: string;
  productName: string;
  category: string;
  quantity: number;
  total: number;
};

type Purchase = {
  purchaseId: string;
  warehouseId: string;
  warehouseName: string;
  vendor: string;
  invoice: string;
  purchasedAt: string;
  status: string;
  total: number;
  items: PurchaseLine[];
};

type ReportCard = {
  kind: ReportKind;
  title: string;
  description: string;
  icon: typeof ShoppingCart;
};

type ExportHistoryEntry = {
  exportId: string;
  reportKind: ReportKind;
  format: "excel" | "pdf";
  exportedBy: string;
  createdAt: string;
};

const reports: ReportCard[] = [
  { kind: "purchases", title: "Purchase Report", description: "Purchase orders, vendors, dates, and totals.", icon: ShoppingCart },
  { kind: "category", title: "Category-wise Purchase Report", description: "Quantity and spend grouped by product category.", icon: Tags },
  { kind: "vendor", title: "Vendor-wise Purchase Report", description: "Order count and spend grouped by vendor.", icon: Store },
  { kind: "warehouse", title: "Warehouse-wise Purchase Report", description: "Purchase activity grouped by warehouse.", icon: WarehouseIcon },
];

const buildTable = (kind: ReportKind, purchases: Purchase[]): ExportTable => {
  if (kind === "purchases") {
    return {
      headers: ["Purchase ID", "Date", "Warehouse", "Vendor", "Invoice", "Status", "Items", "Total"],
      rows: purchases.map((purchase) => [
        purchase.purchaseId,
        new Date(purchase.purchasedAt).toLocaleDateString("en-IN"),
        purchase.warehouseName,
        purchase.vendor,
        purchase.invoice,
        purchase.status,
        purchase.items.length,
        formatAmountForExport(purchase.total),
      ]),
    };
  }

  if (kind === "category") {
    const groups = new Map<string, { products: Set<string>; orders: Set<string>; quantity: number; spend: number }>();
    purchases.forEach((purchase) => purchase.items.forEach((item) => {
      const category = item.category || "Uncategorized";
      const group = groups.get(category) ?? { products: new Set<string>(), orders: new Set<string>(), quantity: 0, spend: 0 };
      group.products.add(item.productId);
      group.orders.add(purchase.purchaseId);
      group.quantity += item.quantity;
      group.spend += item.total;
      groups.set(category, group);
    }));
    return {
      headers: ["Category", "Products", "Purchase Orders", "Quantity", "Spend"],
      rows: [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([category, group]) => [
        category,
        group.products.size,
        group.orders.size,
        formatQuantityForExport(group.quantity),
        formatAmountForExport(group.spend),
      ]),
    };
  }

  const groups = new Map<string, { orders: number; items: number; spend: number }>();
  purchases.forEach((purchase) => {
    const label = kind === "vendor" ? purchase.vendor : purchase.warehouseName;
    const group = groups.get(label) ?? { orders: 0, items: 0, spend: 0 };
    group.orders += 1;
    group.items += purchase.items.length;
    group.spend += purchase.total;
    groups.set(label, group);
  });
  return {
    headers: [kind === "vendor" ? "Vendor" : "Warehouse", "Purchase Orders", "Line Items", "Spend"],
    rows: [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, group]) => [
      label,
      group.orders,
      group.items,
      formatAmountForExport(group.spend),
    ]),
  };
};

export default function InventoryReports() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeReport, setActiveReport] = useState<ReportKind | null>(null);
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [warehouseId, setWarehouseId] = useState("all");
  const [exportHistory, setExportHistory] = useState<ExportHistoryEntry[]>([]);
  const [exporting, setExporting] = useState<string | null>(null);

  const loadPurchases = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await inventoryFetch("/api/inventory/purchases");
      if (redirectIfInventorySessionMissing(response)) return;
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not load purchase data.");
      setPurchases(result.data as Purchase[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load purchase data.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadExportHistory = useCallback(async () => {
    try {
      const response = await inventoryFetch("/api/inventory/report-exports");
      if (redirectIfInventorySessionMissing(response)) return;
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not load export history.");
      setExportHistory(result.data as ExportHistoryEntry[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load export history.");
    }
  }, []);

  useEffect(() => {
    void loadPurchases();
    void loadExportHistory();
  }, [loadPurchases, loadExportHistory]);

  const warehouses = useMemo(() => {
    const items = new Map<string, string>();
    purchases.forEach((purchase) => items.set(purchase.warehouseId, purchase.warehouseName));
    return [...items.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [purchases]);

  const filteredPurchases = useMemo(() => {
    const { from, to } = dateRangeKeys(dateRange);
    return purchases.filter((purchase) => {
      const date = localDateKey(purchase.purchasedAt);
      return (warehouseId === "all" || purchase.warehouseId === warehouseId) &&
        (!from || date >= from) && (!to || date <= to);
    });
  }, [purchases, dateRange, warehouseId]);

  const selectedCard = reports.find((report) => report.kind === activeReport);
  const table = activeReport ? buildTable(activeReport, filteredPurchases) : null;
  const filterMeta = () => {
    const range = dateRangeKeys(dateRange);
    const warehouseName = warehouses.find(([id]) => id === warehouseId)?.[1] || "All warehouses";
    return [
      `Date range: ${range.from || range.to ? `${range.from || "Start"} - ${range.to || "End"}` : "All dates"}`,
      `Warehouse: ${warehouseName}`,
    ];
  };

  const recordExport = async (kind: ReportKind, format: "excel" | "pdf", useFilters: boolean) => {
    const range = useFilters ? dateRangeKeys(dateRange) : { from: "", to: "" };
    const selectedWarehouse = useFilters ? warehouses.find(([id]) => id === warehouseId)?.[1] || "All warehouses" : "All warehouses";
    const response = await inventoryFetch("/api/inventory/report-exports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportKind: kind, format, dateFrom: range.from, dateTo: range.to, warehouseName: selectedWarehouse }),
    });
    if (redirectIfInventorySessionMissing(response)) return false;
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.error || "Could not record report export.");
    setExportHistory((current) => [result.data as ExportHistoryEntry, ...current].slice(0, 500));
    return true;
  };

  const downloadReport = async (kind: ReportKind) => {
    const report = reports.find((item) => item.kind === kind)!;
    const key = `${kind}:excel`;
    setExporting(key);
    setError("");
    try {
      if (await recordExport(kind, "excel", false)) {
        exportExcel(`${kind}-purchase-report`, [{ name: report.title, table: buildTable(kind, purchases) }]);
      }
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Could not export report.");
    } finally {
      setExporting(null);
    }
  };

  const exportCurrentReport = async (format: "excel" | "pdf") => {
    if (!activeReport || !table || !selectedCard) return;
    const key = `${activeReport}:${format}`;
    setExporting(key);
    setError("");
    try {
      if (!await recordExport(activeReport, format, true)) return;
      const filename = `${activeReport}-purchase-report`;
      if (format === "excel") {
        exportExcel(filename, [{ name: selectedCard.title, table }]);
      } else {
        exportPdf({ filename, title: selectedCard.title, meta: filterMeta(), table });
      }
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Could not export report.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
        <div className="flex items-center gap-3">
          {activeReport && <Button type="button" variant="ghost" size="icon" onClick={() => setActiveReport(null)} className="text-slate-300 hover:bg-slate-800 hover:text-white" aria-label="Back to reports"><ArrowLeft className="h-5 w-5" /></Button>}
          <div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">{selectedCard?.title || "Reports"}</h1>
            <p className="mt-1 text-sm text-slate-400">{selectedCard?.description || "View, filter, and download inventory purchase reports."}</p>
          </div>
        </div>
        {activeReport && <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={Boolean(exporting)} onClick={() => void exportCurrentReport("excel")} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"><FileSpreadsheet className="mr-2 h-4 w-4" />Export Excel</Button>
          <Button type="button" disabled={Boolean(exporting)} onClick={() => void exportCurrentReport("pdf")} className="bg-cyan-500 text-slate-950 hover:bg-cyan-400"><FileText className="mr-2 h-4 w-4" />Export PDF</Button>
        </div>}
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      {!activeReport ? (
        loading ? <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-10 text-center text-slate-400">Loading reports...</div> : (
          <div className="grid gap-4 md:grid-cols-2">
            {reports.map(({ kind, title, description, icon: Icon }) => (
              <article key={kind} className="rounded-xl border border-slate-700 bg-slate-900/60 p-5 shadow-lg">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300"><Icon className="h-5 w-5" /></div>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold text-white">{title}</h2>
                    <p className="mt-1 text-sm text-slate-400">{description}</p>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button type="button" onClick={() => setActiveReport(kind)} className="bg-cyan-500 text-slate-950 hover:bg-cyan-400"><BarChart3 className="mr-2 h-4 w-4" />Open report</Button>
                  <Button type="button" variant="outline" disabled={Boolean(exporting)} onClick={() => void downloadReport(kind)} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"><Download className="mr-2 h-4 w-4" />Download Excel</Button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        <>
          <div className="mb-4 grid gap-3 rounded-xl border border-slate-700 bg-slate-900/60 p-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium text-slate-300">
              Date range
              <InventoryDateRangePicker value={dateRange} onChange={setDateRange} />
            </label>
            <label className="space-y-2 text-sm font-medium text-slate-300">
              Warehouse
              <Select value={warehouseId} onValueChange={setWarehouseId}>
                <SelectTrigger aria-label="Filter by warehouse" className="h-10 border-slate-600 bg-slate-950/60 text-white"><SelectValue /></SelectTrigger>
                <SelectContent className="border-slate-700 bg-slate-900 text-white">
                  <SelectItem value="all">All warehouses</SelectItem>
                  {warehouses.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
          </div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-400">
            <span>{filteredPurchases.length} purchase orders</span>
            {loading && <span>Refreshing...</span>}
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400"><tr>{table?.headers.map((header) => <th key={header} className="px-4 py-3 font-medium">{header}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-700/80">
                  {table?.rows.map((row, rowIndex) => <tr key={`${activeReport}-${rowIndex}`} className="text-slate-200">{row.map((cell, cellIndex) => <td key={`${rowIndex}-${cellIndex}`} className="whitespace-nowrap px-4 py-3">{cell}</td>)}</tr>)}
                  {!loading && !table?.rows.length && <tr><td colSpan={table?.headers.length || 1} className="px-4 py-12 text-center text-slate-500">No purchases match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <div className="mt-5 overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl">
        <div className="border-b border-slate-700 px-4 py-3">
          <h2 className="font-semibold text-white">Export History</h2>
          <p className="mt-1 text-xs text-slate-400">Recent report downloads and exports</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3 font-medium">Export ID</th><th className="px-4 py-3 font-medium">Report</th><th className="px-4 py-3 font-medium">Exported At</th><th className="px-4 py-3 font-medium">Exported By</th></tr></thead>
            <tbody className="divide-y divide-slate-700/80">
              {exportHistory.map((entry) => <tr key={entry.exportId} className="text-slate-200"><td className="whitespace-nowrap px-4 py-3 font-mono text-cyan-300">{entry.exportId}</td><td className="px-4 py-3">{reports.find((report) => report.kind === entry.reportKind)?.title || entry.reportKind} · {entry.format.toUpperCase()}</td><td className="whitespace-nowrap px-4 py-3 text-slate-400">{new Date(entry.createdAt).toLocaleString("en-IN")}</td><td className="px-4 py-3 text-slate-300">{entry.exportedBy}</td></tr>)}
              {!exportHistory.length && <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500">No reports exported yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
