import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Boxes,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  IndianRupee,
  Receipt,
  ShoppingCart,
  Store,
  X,
} from "lucide-react";
import type { DateRange } from "react-day-picker";
import { InventoryDateRangePicker, dateRangeKeys } from "@/components/inventory-date-range-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";

type PurchaseItem = {
  productId: string;
  productName: string;
  category: string;
  variation: string;
  unit: string;
  price: number;
  quantity: number;
  total: number;
};

type Purchase = {
  purchaseId: string;
  warehouseName: string;
  vendor: string;
  invoice: string;
  purchasedAt: string;
  items: PurchaseItem[];
  total: number;
  status: "Pending" | "Approved" | "Voided";
};

type Props = {
  totalProducts: number;
  totalWarehouses: number;
  totalCategories: number;
};

const COLORS = ["#22d3ee", "#3b82f6", "#a78bfa", "#f472b6", "#fbbf24", "#34d399", "#fb923c", "#94a3b8"];
const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const compact = (n: number) =>
  n >= 10000000 ? `${(n / 10000000).toFixed(1)}Cr` : n >= 100000 ? `${(n / 100000).toFixed(1)}L` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n));
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const dateInputClass =
  "h-10 rounded-md border border-slate-600 bg-slate-950/60 px-3 text-sm text-white outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 [color-scheme:dark]";

const hoverCursor = { fill: "rgba(34, 211, 238, 0.08)" };

const tooltipStyle = {
  backgroundColor: "#0f172a",
  border: "1px solid #22d3ee",
  borderRadius: 8,
  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.4)",
  color: "#fff",
  fontSize: 12,
};

const tooltipItemStyle = { color: "#f8fafc" };
const tooltipLabelStyle = { color: "#67e8f9", fontWeight: 600 };

function sumBy<T>(rows: T[], key: (r: T) => string, value: (r: T) => number) {
  const map = new Map<string, number>();
  rows.forEach((r) => map.set(key(r), (map.get(key(r)) || 0) + value(r)));
  return [...map.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
}

function Kpi({ icon: Icon, label, value, sub, tone }: { icon: typeof Boxes; label: string; value: string; sub?: string; tone: string }) {
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-xl backdrop-blur-sm">
      <div className="flex items-center justify-between">
        <span className="min-w-0 text-[10px] font-medium uppercase leading-tight tracking-wide text-slate-400 sm:text-xs">{label}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 min-w-0 break-words text-lg font-bold text-white sm:text-2xl">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

function Card({ title, subtitle, children, className = "" }: { title: string; subtitle?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-slate-700 bg-slate-900/50 p-5 shadow-xl backdrop-blur-sm ${className}`}>
      <h2 className="text-base font-semibold text-white">{title}</h2>
      {subtitle && <p className="mb-4 mt-0.5 text-xs text-slate-400">{subtitle}</p>}
      {!subtitle && <div className="mb-4" />}
      {children}
    </div>
  );
}

function Empty() {
  return <div className="flex h-64 items-center justify-center text-sm text-slate-500">No purchases match these filters</div>;
}

type StoreProductRow = { name: string; total: number } & Record<string, string | number>;

export default function InventoryOverview({ totalProducts, totalWarehouses, totalCategories }: Props) {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedStore, setSelectedStore] = useState("all");
  const { from: fromDate, to: toDate } = dateRangeKeys(dateRange);

  const loadPurchases = useCallback(async () => {
    try {
      const response = await inventoryFetch("/api/inventory/purchases");
      if (redirectIfInventorySessionMissing(response)) return;
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not load purchases.");
      setPurchases(result.data as Purchase[]);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load purchases.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPurchases();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadPurchases();
    };
    const timer = window.setInterval(refreshWhenVisible, 30000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [loadPurchases]);

  const allCategories = useMemo(
    () =>
      [...new Set(purchases.filter((p) => p.status !== "Voided").flatMap((p) => p.items.map((i) => i.category)))].sort(),
    [purchases],
  );

  const stats = useMemo(() => {
    const from = fromDate ? new Date(`${fromDate}T00:00:00`) : null;
    const to = toDate ? new Date(`${toDate}T23:59:59.999`) : null;
    const categorySet = new Set(selectedCategories);

    const rows = purchases
      .filter((p) => p.status === "Approved")
      .filter((p) => {
        const date = new Date(p.purchasedAt);
        return (!from || date >= from) && (!to || date <= to);
      })
      .map((p) => {
        const items = categorySet.size ? p.items.filter((i) => categorySet.has(i.category)) : p.items;
        return { purchase: p, items, total: items.reduce((s, i) => s + i.total, 0) };
      })
      .filter((row) => row.items.length > 0);

    const total = rows.reduce((s, r) => s + r.total, 0);
    const allItems = rows.flatMap((r) =>
      r.items.map((i) => ({ ...i, vendor: r.purchase.vendor, warehouseName: r.purchase.warehouseName })),
    );

    const monthMap = new Map<string, { key: string; label: string; total: number; orders: number }>();
    rows.forEach((r) => {
      const date = new Date(r.purchase.purchasedAt);
      const key = monthKey(date);
      const month = monthMap.get(key) ?? {
        key,
        label: date.toLocaleString("en", { month: "short", year: "2-digit" }),
        total: 0,
        orders: 0,
      };
      month.total += r.total;
      month.orders += 1;
      monthMap.set(key, month);
    });

    const topItems = Object.values(
      allItems.reduce<Record<string, { name: string; quantity: number; total: number; unit: string }>>((acc, i) => {
        const a = acc[i.productId] || (acc[i.productId] = { name: i.productName, quantity: 0, total: 0, unit: i.unit });
        a.quantity += i.quantity;
        a.total += i.total;
        return acc;
      }, {}),
    )
      .sort((a, b) => b.total - a.total)
      .slice(0, 7);

    return {
      rows,
      total,
      lineCount: allItems.length,
      avg: rows.length ? total / rows.length : 0,
      vendorCount: new Set(rows.map((r) => r.purchase.vendor)).size,
      pending: purchases.filter((p) => p.status === "Pending").length,
      approved: rows.filter((r) => r.purchase.status === "Approved").length,
      months: [...monthMap.values()].sort((a, b) => a.key.localeCompare(b.key)),
      topItems,
      allItems,
      byCategory: sumBy(allItems, (i) => i.category, (i) => i.total),
      byVendor: sumBy(rows, (r) => r.purchase.vendor, (r) => r.total).slice(0, 6),
      byWarehouse: sumBy(rows, (r) => r.purchase.warehouseName, (r) => r.total),
      recent: [...rows]
        .sort((a, b) => +new Date(b.purchase.purchasedAt) - +new Date(a.purchase.purchasedAt))
        .slice(0, 6),
    };
  }, [purchases, fromDate, toDate, selectedCategories]);

  const storeNames = useMemo(
    () => [...new Set(purchases.filter((p) => p.status === "Approved").map((p) => p.warehouseName))].sort(),
    [purchases],
  );

  const productsByStore = useMemo(() => {
    const byProduct = new Map<string, StoreProductRow>();
    stats.allItems
      .filter((item) => selectedStore === "all" || item.warehouseName === selectedStore)
      .forEach((item) => {
        const row: StoreProductRow = byProduct.get(item.productId) ?? { name: item.productName, total: 0 };
        row.total += item.total;
        row[item.warehouseName] = (Number(row[item.warehouseName]) || 0) + item.total;
        byProduct.set(item.productId, row);
      });
    return [...byProduct.values()].sort((a, b) => b.total - a.total);
  }, [stats.allItems, selectedStore]);

  const toggleCategory = (category: string) => {
    setSelectedCategories((current) =>
      current.includes(category) ? current.filter((c) => c !== category) : [...current, category],
    );
  };

  const filtersActive = Boolean(dateRange?.from || dateRange?.to || selectedCategories.length);
  const categoryLabel =
    selectedCategories.length === 0
      ? "All categories"
      : selectedCategories.length <= 2
        ? selectedCategories.join(", ")
        : `${selectedCategories.length} selected`;

  if (loading) return <p className="text-sm text-slate-400">Loading overview...</p>;

  const monthlyHasData = stats.months.length > 0;

  return (
    <section>
      <div className="mb-5 sm:mb-6">
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Overview</h1>
        <p className="mt-1 text-sm text-slate-400">Inventory and purchase summary at a glance</p>
      </div>
      {error && <p className="mb-4 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}

      <div className="mb-4 rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-xl backdrop-blur-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-400">
            <span>Date range</span>
            <InventoryDateRangePicker value={dateRange} onChange={setDateRange} />
          </div>
          <div className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-400">
            Categories
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className={`${dateInputClass} flex w-56 items-center justify-between text-left`}>
                  <span className="truncate text-white">{categoryLabel}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-56 border-slate-700 bg-slate-900 p-1 text-white">
                {allCategories.length ? (
                  allCategories.map((category) => {
                    const active = selectedCategories.includes(category);
                    return (
                      <button
                        key={category}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleCategory(category)}
                        className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm normal-case text-slate-200 hover:bg-slate-800"
                      >
                        {category}
                        {active && <Check className="h-4 w-4 text-cyan-300" />}
                      </button>
                    );
                  })
                ) : (
                  <p className="px-3 py-2 text-xs normal-case text-slate-500">No categories yet</p>
                )}
              </PopoverContent>
            </Popover>
          </div>
          {filtersActive && (
            <button
              type="button"
              onClick={() => {
                setDateRange(undefined);
                setSelectedCategories([]);
              }}
              className="inline-flex h-10 items-center gap-1 rounded-md px-3 text-sm text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" /> Clear filters
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={IndianRupee} label="Total Purchases" value={money(stats.total)} sub={`${stats.rows.length} purchase orders`} tone="bg-cyan-500/20 text-cyan-300" />
        <Kpi icon={ShoppingCart} label="Line Items" value={String(stats.lineCount)} sub="Products bought" tone="bg-blue-500/20 text-blue-300" />
        <Kpi icon={Boxes} label="Total Products" value={String(totalProducts)} sub={`${totalCategories} categories`} tone="bg-violet-500/20 text-violet-300" />
        <Kpi icon={Building2} label="Warehouses" value={String(totalWarehouses)} sub="Active locations" tone="bg-emerald-500/20 text-emerald-300" />
        <Kpi icon={Receipt} label="Avg. Order Value" value={money(stats.avg)} tone="bg-amber-500/20 text-amber-300" />
        <Kpi icon={Store} label="Vendors" value={String(stats.vendorCount)} sub="Purchased from" tone="bg-pink-500/20 text-pink-300" />
        <Kpi icon={CheckCircle2} label="Approved" value={String(stats.approved)} sub="Purchase orders" tone="bg-emerald-500/20 text-emerald-300" />
        <Kpi icon={Clock} label="Pending" value={String(stats.pending)} sub="Awaiting approval" tone="bg-orange-500/20 text-orange-300" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Monthly Purchases" subtitle="Spend per month" className="lg:col-span-2">
          {monthlyHasData ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={stats.months}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} tickFormatter={compact} />
                <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} cursor={hoverCursor} formatter={(v: number) => money(v)} />
                <Bar dataKey="total" name="Purchases" fill="#22d3ee" radius={[6, 6, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <Empty />
          )}
        </Card>

        <Card title="Purchases by Category" subtitle="Share of total spend">
          {stats.byCategory.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={stats.byCategory} dataKey="total" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3} stroke="none">
                  {stats.byCategory.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} formatter={(v: number) => money(v)} />
                <Legend wrapperStyle={{ fontSize: 12, color: "#cbd5e1" }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <Empty />
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Top Purchased Items" subtitle="Highest spend by product">
          {stats.topItems.length ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={stats.topItems} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" stroke="#94a3b8" fontSize={12} tickLine={false} tickFormatter={compact} />
                <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={12} width={100} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} cursor={hoverCursor} formatter={(v: number) => money(v)} />
                <Bar dataKey="total" name="Spend" radius={[0, 6, 6, 0]}>
                  {stats.topItems.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <Empty />
          )}
        </Card>

        <Card title="Top Vendors" subtitle="Highest spend by vendor">
          {stats.byVendor.length ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={stats.byVendor}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} tickFormatter={compact} />
                <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} cursor={hoverCursor} formatter={(v: number) => money(v)} />
                <Bar dataKey="total" name="Spend" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <Empty />
          )}
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Products by Store" subtitle="Which store each product was purchased for">
          <div className="mb-4 max-w-xs">
            <Select value={selectedStore} onValueChange={setSelectedStore}>
              <SelectTrigger aria-label="Select warehouse or store" className="border-slate-700 bg-slate-900/60 text-slate-200">
                <SelectValue placeholder="All warehouses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All warehouses</SelectItem>
                {storeNames.map((name) => (
                  <SelectItem key={name} value={name}>{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {productsByStore.length ? (
            <ResponsiveContainer width="100%" height={Math.max(300, productsByStore.length * 40)}>
              <BarChart data={productsByStore} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" stroke="#94a3b8" fontSize={12} tickLine={false} tickFormatter={compact} />
                <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={12} width={120} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} cursor={hoverCursor} formatter={(v: number) => money(v)} />
                <Legend wrapperStyle={{ fontSize: 12, color: "#cbd5e1" }} />
                {storeNames.map((name, i) => (
                  <Bar key={name} dataKey={name} name={name} stackId="store" fill={COLORS[i % COLORS.length]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <Empty />
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Purchases by Warehouse" subtitle="Spend per location">
          {stats.byWarehouse.length ? (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={stats.byWarehouse} dataKey="total" nameKey="name" outerRadius={85} stroke="none">
                  {stats.byWarehouse.map((_, i) => (
                    <Cell key={i} fill={COLORS[(i + 2) % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} formatter={(v: number) => money(v)} />
                <Legend wrapperStyle={{ fontSize: 12, color: "#cbd5e1" }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <Empty />
          )}
        </Card>

        <Card title="Recent Purchases" subtitle="Latest purchase orders" className="lg:col-span-2">
          {stats.recent.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead className="border-b border-slate-700 text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="py-2 pr-3 font-medium">PO</th>
                    <th className="py-2 pr-3 font-medium">Vendor</th>
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/80 text-slate-200">
                  {stats.recent.map(({ purchase: p, total }) => (
                    <tr key={p.purchaseId}>
                      <td className="py-3 pr-3 font-mono text-cyan-300">{p.purchaseId}</td>
                      <td className="py-3 pr-3">{p.vendor}</td>
                      <td className="py-3 pr-3 text-slate-400">{new Date(p.purchasedAt).toLocaleDateString("en-IN")}</td>
                      <td className="py-3 pr-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs ${p.status === "Approved" ? "bg-emerald-500/20 text-emerald-300" : "bg-orange-500/20 text-orange-300"}`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 text-right font-medium text-white">{money(total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty />
          )}
        </Card>
      </div>
    </section>
  );
}
