import { Fragment, useMemo, useState } from "react";
import { Activity, FileSpreadsheet, FileText, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exportExcel, exportPdf, formatQuantityForExport, type ExportTable } from "@/lib/inventory-export";
import { TablePagination, usePagination } from "@/components/inventory-pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

type Props = {
  products: Product[];
  warehouses: Warehouse[];
  stock: StockBalance[];
};

function formatQuantity(value: number) {
  return Number.isInteger(value) ? String(value) : value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export default function InventoryLiveStock({ products, warehouses, stock }: Props) {
  const [query, setQuery] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const categories = useMemo(() => {
    const names = new Set<string>();
    products.forEach((product) => product.category && names.add(product.category));
    stock.forEach((entry) => entry.category && names.add(entry.category));
    return [...names].sort();
  }, [products, stock]);
  const allWarehouses = useMemo(() => {
    const byId = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
    stock.forEach((entry) => {
      if (!byId.has(entry.warehouseId)) byId.set(entry.warehouseId, { id: entry.warehouseId, name: entry.warehouseName, address: "" });
    });
    return [...byId.values()];
  }, [warehouses, stock]);
  const visibleWarehouses = warehouseFilter === "all"
    ? allWarehouses
    : allWarehouses.filter((warehouse) => warehouse.id === warehouseFilter);
  const groups = useMemo(() => {
    const byKey = new Map<string, { product: { id: string; name: string; category: string }; variation: string; unit: string }>();
    products.forEach((product) => {
      const variations = product.variations.length ? product.variations : [{ id: "", preset: "—", unit: "—", price: "" }];
      variations.forEach((variation) => byKey.set(`${product.id}|${variation.preset}|${variation.unit}`, {
        product: { id: product.id, name: product.name, category: product.category },
        variation: variation.preset,
        unit: variation.unit,
      }));
    });
    stock.forEach((entry) => byKey.set(`${entry.productId}|${entry.variation}|${entry.unit}`, {
      product: { id: entry.productId, name: entry.productName, category: entry.category },
      variation: entry.variation,
      unit: entry.unit,
    }));
    const grouped = new Map<string, { product: { id: string; name: string; category: string }; variations: { variation: string; unit: string }[] }>();
    byKey.forEach(({ product, variation, unit }) => {
      const group = grouped.get(product.id) ?? { product, variations: [] };
      group.variations.push({ variation, unit });
      grouped.set(product.id, group);
    });
    return [...grouped.values()]
      .filter((group) => categoryFilter === "all" || group.product.category === categoryFilter)
      .filter((group) => `${group.product.name} ${group.product.category}`.toLowerCase().includes(query.trim().toLowerCase()));
  }, [products, stock, query, categoryFilter]);

  const groupPager = usePagination(groups);

  const quantityFor = (productId: string, variation: string, unit: string, warehouseId: string) =>
    stock.find((entry) => entry.productId === productId && entry.variation === variation && entry.unit === unit && entry.warehouseId === warehouseId)?.quantity || 0;

  const buildTable = (selected: typeof groups): ExportTable => ({
    headers: ["No.", "Product name", "Category", "Variation", ...visibleWarehouses.map((warehouse) => warehouse.name), "Total"],
    rows: selected.flatMap((group, groupIndex) =>
      group.variations.map(({ variation, unit }) => {
        const suffix = unit !== "—" ? ` ${unit}` : "";
        const total = visibleWarehouses.reduce((sum, warehouse) => sum + quantityFor(group.product.id, variation, unit, warehouse.id), 0);
        return [
          groupIndex + 1,
          group.product.name,
          group.product.category,
          unit !== "—" ? `${variation} - ${unit}` : variation,
          ...visibleWarehouses.map((warehouse) => `${formatQuantityForExport(quantityFor(group.product.id, variation, unit, warehouse.id))}${suffix}`),
          `${formatQuantityForExport(total)}${suffix}`,
        ];
      }),
    ),
  });

  const exportLiveStockExcel = () => exportExcel("live-stock", [{ name: "Live Stock", table: buildTable(groups) }]);
  const exportLiveStockPdf = () =>
    exportPdf({ filename: "live-stock", title: "Live Stock", meta: [`Warehouses: ${visibleWarehouses.map((warehouse) => warehouse.name).join(", ") || "-"}`], table: buildTable(groups) });
  const exportProductPdf = (group: (typeof groups)[number]) =>
    exportPdf({ filename: `live-stock-${group.product.id}`, title: `Live Stock - ${group.product.name}`, meta: [`Category: ${group.product.category || "-"}`], table: buildTable([group]) });

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Inventory overview</p>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Live Stock</h1>
          <p className="mt-1 text-sm text-slate-400">See approved stock quantities for every item across your warehouses.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={exportLiveStockExcel} disabled={!groups.length} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white">
            <FileSpreadsheet className="mr-2 h-4 w-4" /> Export Excel
          </Button>
          <Button type="button" variant="outline" onClick={exportLiveStockPdf} disabled={!groups.length} className="border-cyan-900/70 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/70 hover:text-white">
            <FileText className="mr-2 h-4 w-4" /> Download PDF
          </Button>
        </div>
      </div>

      <div className="mb-5 grid gap-3 rounded-xl border border-slate-700 bg-slate-900/50 p-4 md:grid-cols-3">
        <label className="space-y-2 text-sm font-medium text-slate-300">
          Warehouse
          <Select value={warehouseFilter} onValueChange={setWarehouseFilter}>
            <SelectTrigger aria-label="Filter by warehouse" className="border-slate-600 bg-slate-950/60 text-white"><SelectValue /></SelectTrigger>
            <SelectContent className="border-slate-700 bg-slate-900 text-white">
              <SelectItem value="all">All warehouses</SelectItem>
              {warehouses.map((warehouse) => <SelectItem key={warehouse.id} value={warehouse.id}>{warehouse.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
        <label className="space-y-2 text-sm font-medium text-slate-300">
          Category
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger aria-label="Filter by category" className="border-slate-600 bg-slate-950/60 text-white"><SelectValue /></SelectTrigger>
            <SelectContent className="border-slate-700 bg-slate-900 text-white">
              <SelectItem value="all">All categories</SelectItem>
              {categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
        <label className="space-y-2 text-sm font-medium text-slate-300">
          Search item
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Product or category" className="border-slate-600 bg-slate-950/60 pl-9 text-white placeholder:text-slate-500" aria-label="Search live stock items" />
          </div>
        </label>
      </div>

      {allWarehouses.length && groups.length ? (
        <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">No.</th>
                  <th className="px-4 py-3">Product name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Variation</th>
                  {visibleWarehouses.map((warehouse) => <th key={warehouse.id} className="min-w-32 px-4 py-3">{warehouse.name}</th>)}
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/80">
                {groupPager.pageItems.map(({ product, variations }, index) => (
                  <Fragment key={product.id}>
                    {variations.map(({ variation, unit }, variationIndex) => {
                      const total = visibleWarehouses.reduce((sum, warehouse) => sum + quantityFor(product.id, variation, unit, warehouse.id), 0);
                      return (
                        <tr key={`${variation}-${unit}`} className="text-slate-200">
                          {variationIndex === 0 && (
                            <>
                              <td rowSpan={variations.length} className="px-4 py-3 align-top text-slate-400">{(groupPager.page - 1) * groupPager.pageSize + index + 1}</td>
                              <td rowSpan={variations.length} className="px-4 py-3 align-top font-medium text-white">{product.name}</td>
                              <td rowSpan={variations.length} className="px-4 py-3 align-top text-slate-300">{product.category}</td>
                            </>
                          )}
                          <td className="px-4 py-3 text-slate-300">{variation}{unit !== "—" ? ` · ${unit}` : ""}</td>
                          {visibleWarehouses.map((warehouse) => {
                            const quantity = quantityFor(product.id, variation, unit, warehouse.id);
                            return <td key={warehouse.id} className="px-4 py-3 text-slate-200">{formatQuantity(quantity)}{unit !== "—" ? ` ${unit}` : ""}</td>;
                          })}
                          <td className="px-4 py-3 text-right font-semibold text-white">{formatQuantity(total)}{unit !== "—" ? ` ${unit}` : ""}</td>
                          {variationIndex === 0 && (
                            <td rowSpan={variations.length} className="px-4 py-3 text-right align-top">
                              <Button type="button" variant="outline" size="sm" onClick={() => exportProductPdf({ product, variations })} aria-label={`Download PDF for ${product.name}`} className="border-cyan-900/70 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/70 hover:text-white">
                                <FileText className="h-4 w-4" />
                              </Button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <TablePagination pager={groupPager} />
        </div>
      ) : (
        <div className="rounded-xl border border-slate-700 bg-slate-900/50 px-5 py-12 text-center text-slate-400">
          <Activity className="mx-auto mb-3 h-8 w-8 text-cyan-300" />
          <p className="font-medium text-slate-200">{allWarehouses.length ? "No matching products" : "Add a warehouse to view stock by location"}</p>
          <p className="mt-1 text-sm">Approve a purchase to add its item quantities to Live Stock.</p>
        </div>
      )}
    </section>
  );
}
