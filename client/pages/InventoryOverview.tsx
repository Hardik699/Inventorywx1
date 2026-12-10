import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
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
  CheckCircle2,
  Clock,
  IndianRupee,
  Receipt,
  ShoppingCart,
  Store,
} from "lucide-react";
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

const tooltipStyle = {
  backgroundColor: "#0f172a",
  border: "1px solid #334155",
  borderRadius: 8,
  color: "#fff",
  fontSize: 12,
};

function sumBy<T>(rows: T[], key: (r: T) => string, value: (r: T) => number) {
  const map = new Map<string, number>();
  rows.forEach((r) => map.set(key(r), (map.get(key(r)) || 0) + value(r)));
  return [...map.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
}

function Kpi({ icon: Icon, label, value, sub, tone }: { icon: typeof Boxes; label: string; value: string; sub?: string; tone: string }) {
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-xl backdrop-blur-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold text-white">{value}</p>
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
  return <div className="flex h-64 items-center justify-center text-sm text-slate-500">No data yet</div>;
}

export default function InventoryOverview({ totalProducts, totalWarehouses, totalCategories }: Props) {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const response = await inventoryFetch("/api/inventory/purchases");
        if (redirectIfInventorySessionMissing(response)) return;
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || "Could not load purchases.");
        setPurchases(result.data as Purchase[]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load purchases.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const stats = useMemo(() => {
    const valid = purchases.filter((p) => p.status !== "Voided");
    const total = valid.reduce((s, p) => s + p.total, 0);
    const items = valid.flatMap((p) => p.items.map((i) => ({ ...i, vendor: p.vendor })));
    const now = new Date();
    const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const thisMonth = valid
      .filter((p) => monthKey(new Date(p.purchasedAt)) === monthKey(now))
      .reduce((s, p) => s + p.total, 0);

    const months: { key: string; label: string; total: number; orders: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: monthKey(d), label: d.toLocaleString("en", { month: "short", year: "2-digit" }), total: 0, orders: 0 });
    }
    valid.forEach((p) => {
      const m = months.find((x) => x.key === monthKey(new Date(p.purchasedAt)));
      if (m) {
        m.total += p.total;
        m.orders += 1;
      }
    });

    const topItems = Object.values(
      items.reduce<Record<string, { name: string; quantity: number; total: number; unit: string }>>((acc, i) => {
        const a = acc[i.productId] || (acc[i.productId] = { name: i.productName, quantity: 0, total: 0, unit: i.unit });
        a.quantity += i.quantity;
        a.total += i.total;
        return acc;
      }, {}),
    )
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);

    return {
      valid,
      total,
      thisMonth,
      avg: valid.length ? total / valid.length : 0,
      pending: purchases.filter((p) => p.status === "Pending").length,
      approved: purchases.filter((p) => p.status === "Approved").length,
      months,
      topItems,
      byCategory: sumBy(items, (i) => i.category, (i) => i.total),
      byVendor: sumBy(valid, (p) => p.vendor, (p) => p.total).slice(0, 6),
      byWarehouse: sumBy(valid, (p) => p.warehouseName, (p) => p.total),
      recent: [...valid].sort((a, b) => +new Date(b.purchasedAt) - +new Date(a.purchasedAt)).slice(0, 6),
    };
  }, [purchases]);

  if (loading) return <p className="text-sm text-slate-400">Loading overview...</p>;

  const monthlyHasData = stats.months.some((m) => m.total > 0);

  return (
    <section>
      <div className="mb-5 sm:mb-6">
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Overview</h1>
        <p className="mt-1 text-sm text-slate-400">Inventory and purchase summary at a glance</p>
      </div>
      {error && <p className="mb-4 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={IndianRupee} label="Total Purchases" value={money(stats.total)} sub={`${stats.valid.length} purchase orders`} tone="bg-cyan-500/20 text-cyan-300" />
        <Kpi icon={ShoppingCart} label="This Month" value={money(stats.thisMonth)} sub="Current month spend" tone="bg-blue-500/20 text-blue-300" />
        <Kpi icon={Boxes} label="Total Products" value={String(totalProducts)} sub={`${totalCategories} categories`} tone="bg-violet-500/20 text-violet-300" />
        <Kpi icon={Building2} label="Warehouses" value={String(totalWarehouses)} sub="Active locations" tone="bg-emerald-500/20 text-emerald-300" />
        <Kpi icon={Receipt} label="Avg. Order Value" value={money(stats.avg)} tone="bg-amber-500/20 text-amber-300" />
        <Kpi icon={Store} label="Vendors" value={String(new Set(stats.valid.map((p) => p.vendor)).size)} sub="Purchased from" tone="bg-pink-500/20 text-pink-300" />
        <Kpi icon={CheckCircle2} label="Approved" value={String(stats.approved)} sub="Purchase orders" tone="bg-emerald-500/20 text-emerald-300" />
        <Kpi icon={Clock} label="Pending" value={String(stats.pending)} sub="Awaiting approval" tone="bg-orange-500/20 text-orange-300" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Monthly Purchases" subtitle="Last 6 months spend" className="lg:col-span-2">
          {monthlyHasData ? (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={stats.months}>
                <defs>
                  <linearGradient id="purchaseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} tickFormatter={compact} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => money(v)} />
                <Area type="monotone" dataKey="total" name="Purchases" stroke="#22d3ee" strokeWidth={2} fill="url(#purchaseFill)" />
              </AreaChart>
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
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => money(v)} />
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
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#1e293b" }} formatter={(v: number) => money(v)} />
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
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#1e293b" }} formatter={(v: number) => money(v)} />
                <Bar dataKey="total" name="Spend" fill="#3b82f6" radius={[6, 6, 0, 0]} />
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
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => money(v)} />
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
                  {stats.recent.map((p) => (
                    <tr key={p.purchaseId}>
                      <td className="py-3 pr-3 font-mono text-cyan-300">{p.purchaseId}</td>
                      <td className="py-3 pr-3">{p.vendor}</td>
                      <td className="py-3 pr-3 text-slate-400">{new Date(p.purchasedAt).toLocaleDateString("en-IN")}</td>
                      <td className="py-3 pr-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs ${p.status === "Approved" ? "bg-emerald-500/20 text-emerald-300" : "bg-orange-500/20 text-orange-300"}`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 text-right font-medium text-white">{money(p.total)}</td>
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
