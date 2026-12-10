import { useEffect, useState } from "react";
import { Bell, CalendarCheck, Package, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inventoryFetch, inventoryWelcomeShownKey } from "@/lib/inventory-session";

const LOW_STOCK_LIMIT = 3;

type Summary = {
  pendingApprovals: number;
  lowStock: number;
  monthlyClosingDue: boolean;
};

type View = "notifications" | "closing-stock";

type Props = {
  onNavigate: (view: View) => void;
};

async function loadList<T>(path: string): Promise<T[]> {
  const response = await inventoryFetch(path);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) throw new Error(path);
  return data.data as T[];
}

async function loadSummary(): Promise<Summary> {
  const [purchases, closings, transfers, stock] = await Promise.all([
    loadList<{ status: string }>("/api/inventory/purchases"),
    loadList<{ status: string; recordedAt: string }>("/api/inventory/closing-stock"),
    loadList<{ status: string }>("/api/inventory/stock-transfers"),
    loadList<{ quantity: number }>("/api/inventory/purchases/stock"),
  ]);
  const now = new Date();
  const closedThisMonth = closings.some((closing) => {
    if (closing.status === "Rejected") return false;
    const recorded = new Date(closing.recordedAt);
    return recorded.getFullYear() === now.getFullYear() && recorded.getMonth() === now.getMonth();
  });
  return {
    pendingApprovals:
      purchases.filter((item) => item.status === "Pending").length +
      closings.filter((item) => item.status === "Pending").length +
      transfers.filter((item) => item.status === "Pending").length,
    lowStock: stock.filter((balance) => balance.quantity < LOW_STOCK_LIMIT).length,
    monthlyClosingDue: !closedThisMonth,
  };
}

export default function InventoryWelcomePopup({ onNavigate }: Props) {
  const [open, setOpen] = useState(() => sessionStorage.getItem(inventoryWelcomeShownKey) !== "1");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryFailed, setSummaryFailed] = useState(false);
  const name = localStorage.getItem("currentUser")?.trim() || "there";

  useEffect(() => {
    if (!open) return;
    loadSummary()
      .then(setSummary)
      .catch(() => setSummaryFailed(true));
  }, [open]);

  if (!open || (!summary && !summaryFailed)) return null;

  function dismiss() {
    sessionStorage.setItem(inventoryWelcomeShownKey, "1");
    setOpen(false);
  }

  function go(view: View) {
    dismiss();
    onNavigate(view);
  }

  const tasks: { key: string; icon: typeof Bell; text: string; action: string; view: View }[] = [];
  if (summary?.pendingApprovals) {
    tasks.push({
      key: "approvals",
      icon: Bell,
      text: `${summary.pendingApprovals} request${summary.pendingApprovals === 1 ? " is" : "s are"} waiting for approval. Please check and approve or reject them.`,
      action: "Open Notifications",
      view: "notifications",
    });
  }
  if (summary?.lowStock) {
    tasks.push({
      key: "low-stock",
      icon: Package,
      text: `${summary.lowStock} item${summary.lowStock === 1 ? " is" : "s are"} below ${LOW_STOCK_LIMIT} in stock. Please check and restock.`,
      action: "View low stock",
      view: "notifications",
    });
  }
  if (summary?.monthlyClosingDue) {
    tasks.push({
      key: "closing",
      icon: CalendarCheck,
      text: "Monthly closing is not done yet for this month. Please count the stock and update the Closing Stock.",
      action: "Go to Closing Stock",
      view: "closing-stock",
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="inventory-welcome-title" className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-300">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 id="inventory-welcome-title" className="text-xl font-bold text-white">Welcome back, {name}!</h2>
            <p className="mt-1 text-sm text-slate-400">Thank you for keeping the inventory accurate. Here is what needs your attention.</p>
          </div>
        </div>

        {summaryFailed && (
          <p className="mb-4 rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm text-slate-300">
            We could not load your tasks right now. You can check Notifications and Closing Stock from the sidebar.
          </p>
        )}

        {summary && !tasks.length && (
          <p className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
            Everything is up to date. Great work!
          </p>
        )}

        {tasks.length > 0 && (
          <ul className="mb-5 space-y-3">
            {tasks.map((task) => (
              <li key={task.key} className="flex flex-col gap-2 rounded-lg border border-slate-700 bg-slate-800/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex gap-3">
                  <task.icon className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
                  <p className="text-sm text-slate-200">{task.text}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => go(task.view)}
                  className="shrink-0 bg-cyan-600 text-white hover:bg-cyan-500"
                >
                  {task.action}
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={dismiss}
            className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
          >
            Got it
          </Button>
        </div>
      </div>
    </div>
  );
}
