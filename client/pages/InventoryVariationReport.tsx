import { useCallback, useEffect, useMemo, useState } from "react";
import { Scale } from "lucide-react";
import { VariationDetail } from "@/components/inventory-variation-detail";
import { VariationTable } from "@/components/inventory-variation-table";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";
import type { VariationWarehouse } from "@/lib/inventory-variation";

const fieldClass =
  "h-10 w-full rounded-md border border-slate-600 bg-slate-950/60 px-3 text-sm text-white outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 sm:w-72";

export default function InventoryVariationReport() {
  const [warehouses, setWarehouses] = useState<VariationWarehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await inventoryFetch("/api/inventory/variation-report");
      if (redirectIfInventorySessionMissing(response)) return;
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setLoadError(data?.error || "Could not load variation report.");
        return;
      }
      setWarehouses(data.data);
    } catch {
      setLoadError("Could not reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const visibleWarehouses = useMemo(
    () => (warehouseFilter ? warehouses.filter((warehouse) => warehouse.warehouseId === warehouseFilter) : warehouses),
    [warehouses, warehouseFilter],
  );
  const selectedWarehouse = warehouses.find((warehouse) => warehouse.warehouseId === selectedWarehouseId) ?? null;

  if (selectedWarehouse) {
    return <VariationDetail warehouse={selectedWarehouse} onBack={() => setSelectedWarehouseId(null)} />;
  }

  return (
    <section>
      <div className="mb-5 sm:mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Stock check</p>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Variation Report</h1>
        <p className="mt-1 text-sm text-slate-400">Closing counts compared with live stock, and movement since the last approved closing.</p>
      </div>

      {loadError && (
        <p role="alert" className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {loadError}
        </p>
      )}

      {warehouses.length > 0 && (
        <div className="space-y-4">
          <label className="block space-y-2 text-sm font-medium text-slate-300">
            Warehouse
            <select value={warehouseFilter} onChange={(event) => setWarehouseFilter(event.target.value)} className={fieldClass}>
              <option value="">All warehouses</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.warehouseId} value={warehouse.warehouseId}>
                  {warehouse.warehouseName}
                </option>
              ))}
            </select>
          </label>
          <VariationTable warehouses={visibleWarehouses} onSelect={(warehouse) => setSelectedWarehouseId(warehouse.warehouseId)} />
        </div>
      )}

      {!loading && !warehouses.length && (
        <div className="rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-12 text-center text-slate-500">
          <Scale className="mx-auto mb-3 h-8 w-8 text-slate-500" />
          <p className="font-medium text-slate-300">No closing stock yet</p>
          <p className="mt-1 text-sm">Save a closing stock count to see the variation report.</p>
        </div>
      )}
      {loading && <p className="py-12 text-center text-sm text-slate-500">Loading variation report...</p>}
    </section>
  );
}
