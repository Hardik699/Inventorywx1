import { useCallback, useEffect, useState } from "react";
import { ClipboardList, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TablePagination, usePagination } from "@/components/inventory-pagination";
import InventoryClosingStockForm from "@/pages/InventoryClosingStockForm";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";

type Warehouse = { id: string; name: string; address: string };
type Product = {
  id: string;
  name: string;
  category: string;
  variations: { id: string; preset: string; unit: string; price: string }[];
};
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
type ClosingStockLine = {
  productId: string;
  productName: string;
  category: string;
  variation: string;
  unit: string;
  systemQuantity: number;
  countedQuantity: number;
};
type ClosingStockRecord = {
  id: string;
  warehouseId: string;
  warehouseName: string;
  recordedBy: string;
  recordedAt: string;
  status: "Pending" | "Approved";
  approvedBy: string;
  approvedAt: string;
  lines: ClosingStockLine[];
};

type Props = {
  products: Product[];
  warehouses: Warehouse[];
  stock: StockBalance[];
  onStockChanged: () => void;
};

export default function InventoryClosingStock({ products, warehouses, stock, onStockChanged }: Props) {
  const [records, setRecords] = useState<ClosingStockRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [adding, setAdding] = useState(false);
  const [approvingId, setApprovingId] = useState("");
  const isAdmin = localStorage.getItem("userRole") === "admin";
  const recordPager = usePagination(records);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await inventoryFetch("/api/inventory/closing-stock");
      if (redirectIfInventorySessionMissing(response)) return;
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setLoadError(data?.error || "Could not load closing stock.");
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

  async function approveRecord(id: string) {
    setApprovingId(id);
    setLoadError("");
    try {
      const response = await inventoryFetch(`/api/inventory/closing-stock/${encodeURIComponent(id)}/approve`, { method: "POST" });
      if (redirectIfInventorySessionMissing(response)) return;
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setLoadError(data?.error || "Could not approve closing stock.");
        return;
      }
      await loadRecords();
      onStockChanged();
    } catch {
      setLoadError("Could not reach the server. Try again.");
    } finally {
      setApprovingId("");
    }
  }

  if (adding) {
    return (
      <InventoryClosingStockForm
        products={products}
        warehouses={warehouses}
        stock={stock}
        defaultRecordedBy={localStorage.getItem("currentUser")?.trim() || ""}
        onBack={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          loadRecords();
        }}
      />
    );
  }

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Inventory count</p>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Closing Stock</h1>
          <p className="mt-1 text-sm text-slate-400">Saved stock counts for each store and warehouse.</p>
        </div>
        <Button
          type="button"
          onClick={() => setAdding(true)}
          className="bg-cyan-600 text-white hover:bg-cyan-500"
        >
          <Plus className="mr-2 h-4 w-4" />
          Add Closing Stock
        </Button>
      </div>

      {loadError && (
        <p role="alert" className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {loadError}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Transfer ID</th>
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Variation</th>
                <th className="px-4 py-3 text-right">System Qty</th>
                <th className="px-4 py-3 text-right">Counted Qty</th>
                <th className="px-4 py-3 text-right">Difference</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/80">
              {recordPager.pageItems.map((record) =>
                record.lines.map((line, index) => {
                  const difference = line.countedQuantity - line.systemQuantity;
                  return (
                    <tr key={`${record.id}-${index}`} className="text-slate-200">
                      {index === 0 && (
                        <>
                          <td rowSpan={record.lines.length} className="px-4 py-3 align-top">
                            {new Date(record.recordedAt).toLocaleString("en-IN")}
                          </td>
                          <td rowSpan={record.lines.length} className="px-4 py-3 align-top font-mono text-xs text-cyan-300">
                            {record.id}
                          </td>
                          <td rowSpan={record.lines.length} className="px-4 py-3 align-top">
                            {record.warehouseName}
                          </td>
                        </>
                      )}
                      <td className="px-4 py-3">{line.productName}</td>
                      <td className="px-4 py-3 text-slate-400">{line.category || "—"}</td>
                      <td className="px-4 py-3 text-slate-400">{line.variation || "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{line.systemQuantity}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{line.countedQuantity}</td>
                      <td
                        className={`px-4 py-3 text-right tabular-nums ${
                          difference === 0 ? "text-slate-400" : difference > 0 ? "text-emerald-300" : "text-red-300"
                        }`}
                      >
                        {difference > 0 ? `+${difference}` : difference}
                      </td>
                      {index === 0 && (
                        <td rowSpan={record.lines.length} className="px-4 py-3 align-top">
                          <div className="flex flex-wrap items-center gap-3">
                            <div>
                              <span className={record.status === "Approved" ? "text-emerald-300" : "text-amber-300"}>{record.status}</span>
                              {record.status === "Approved" && record.approvedBy && (
                                <p className="text-xs text-slate-500">by {record.approvedBy}</p>
                              )}
                            </div>
                            {record.status !== "Approved" && isAdmin && (
                              <Button
                                type="button"
                                size="sm"
                                disabled={approvingId === record.id}
                                onClick={() => approveRecord(record.id)}
                                className="bg-emerald-600 text-white hover:bg-emerald-500"
                              >
                                {approvingId === record.id ? "Approving..." : "Approve"}
                              </Button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                }),
              )}
            </tbody>
          </table>
        </div>
        <TablePagination pager={recordPager} />
        {!loading && !records.length && (
          <div className="px-4 py-12 text-center text-slate-500">
            <ClipboardList className="mx-auto mb-3 h-8 w-8 text-slate-500" />
            <p className="font-medium text-slate-300">No closing stock yet</p>
            <p className="mt-1 text-sm">Add a closing stock count to get started.</p>
          </div>
        )}
        {loading && <p className="px-4 py-12 text-center text-sm text-slate-500">Loading closing stock...</p>}
      </div>
    </section>
  );
}
