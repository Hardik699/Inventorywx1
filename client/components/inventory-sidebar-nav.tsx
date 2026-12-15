import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  Bell,
  Boxes,
  Building2,
  ClipboardList,
  Activity,
  BarChart3,
  LayoutDashboard,
  Scale,
  Settings2,
  ShoppingCart,
  Users,
} from "lucide-react";

type NavItem = {
  view: string;
  label: string;
  icon: LucideIcon;
  activeViews?: string[];
};

const navItems: NavItem[] = [
  { view: "overview", label: "Overview", icon: LayoutDashboard },
  { view: "purchases", label: "Purchases", icon: ShoppingCart },
  { view: "live-stock", label: "Live Stock", icon: Activity },
  { view: "stock-transfer", label: "Stock Transfer", icon: ArrowLeftRight },
  { view: "closing-stock", label: "Closing Stock", icon: ClipboardList },
  { view: "reports", label: "Reports", icon: BarChart3 },
  { view: "notifications", label: "Notifications", icon: Bell },
  { view: "variation-report", label: "Variation Report", icon: Scale },
  { view: "products", label: "Product Master", icon: Boxes },
  { view: "warehouses", label: "Warehouse Master", icon: Building2, activeViews: ["warehouses", "warehouse-form"] },
  { view: "options", label: "Manage Options", icon: Settings2 },
  { view: "users", label: "User Management", icon: Users },
];

type Props = {
  activeView: string;
  onSelect: (view: string) => void;
  visibleViews?: string[];
  canManageUsers?: boolean;
};

export default function InventorySidebarNav({ activeView, onSelect, visibleViews, canManageUsers = false }: Props) {
  const items = navItems.filter((item) => item.view !== "users" || canManageUsers);
  const visibleItems = visibleViews ? items.filter((item) => visibleViews.includes(item.view)) : items;
  return (
    <nav aria-label="Inventory navigation" className="flex flex-col gap-1 p-1 lg:p-3">
      {visibleItems.map(({ view, label, icon: Icon, activeViews }) => {
        const active = (activeViews ?? [view]).includes(activeView);
        return (
          <button
            key={view}
            type="button"
            onClick={() => onSelect(view)}
            aria-current={active ? "page" : undefined}
            aria-label={label}
            title={label}
            className={`group relative flex w-full items-center justify-center gap-3 overflow-hidden rounded-xl px-1.5 py-2.5 text-left text-sm font-medium transition-all duration-200 lg:justify-start lg:px-3 ${
              active
                ? "bg-gradient-to-r from-cyan-500/25 to-blue-500/10 text-white shadow-[inset_0_0_0_1px_rgba(34,211,238,0.35)]"
                : "text-slate-400 hover:translate-x-0.5 hover:bg-white/5 hover:text-cyan-200"
            }`}
          >
            <span
              className={`absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-cyan-400 transition-opacity ${
                active ? "opacity-100" : "opacity-0"
              }`}
            />
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                active ? "bg-cyan-400/20 text-cyan-300" : "bg-slate-800/80 text-slate-400 group-hover:text-cyan-300"
              }`}
            >
              <Icon className="h-4 w-4" />
            </span>
            <span className="hidden truncate lg:inline">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
