import { useCallback, useEffect, useState } from "react";
import { Bell, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import InventoryClosingStockDetail, { type ClosingStockRecord } from "@/pages/InventoryClosingStockDetail";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";

type ApprovalKind = "purchase" | "closing" | "transfer";
type Decision = "approve" | "reject";

type PurchaseRecord = {
  purchaseId: string;
  invoice: string;
  warehouseName: string;
  total: number;
  status: string;
  createdBy: string;
  purchasedAt: string;
  vendor: string;
};

type TransferRecord = {
  id: string;
  challanNumber: string;
  fromWarehouseName: string;
  toWarehouseName: string;
  recordedBy: string;
  transferredAt: string;
  status: string;
  totalQuantity: number;
};

type StockBalance = {
  productName: string;
  variation: string;
  unit: string;
  warehouseName: string;
  quantity: number;
};

const LOW_STOCK_LIMIT = 3;

type ApprovalItem = {
  key: string;
  kind: ApprovalKind;
  id: string;
  title: string;
  location: string;
  submittedBy: string;
  at: string;
  details: string;
  closing?: ClosingStockRecord;
};

const kindLabel: Record<ApprovalKind, string> = {
  purchase: "Purchase",
  closing: "Closing Stock",
  transfer: "Stock Transfer",
};

const kindPath: Record<ApprovalKind, string> = {
  purchase: "/api/inventory/purchases",
  closing: "/api/inventory/closing-stock",
  transfer: "/api/inventory/stock-transfers",
};

const decisionRequest: Record<ApprovalKind, Record<Decision, { action: string; method: "POST" | "PATCH" }>> = {
  purchase: {
    approve: { action: "approve", method: "POST" },
    reject: { action: "reject", method: "POST" },
  },
  closing: {
    approve: { action: "approve", method: "POST" },
    reject: { action: "reject", method: "POST" },
  },
  transfer: {
    approve: { action: "complete", method: "PATCH" },
    reject: { action: "reject", method: "POST" },
  },
};

const money = (value: number) => value.toLocaleString("en-IN");

const formatWhen = (value: string) => {
  const time = Date.parse(value);
  return Number.isNaN(time) ? value : new Date(time).toLocaleString("en-IN");
};

async function fetchRecords<T>(path: string): Promise<T[]> {
  const response = await inventoryFetch(path);
  if (redirectIfInventorySessionMissing(response)) return [];
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) throw new Error(data?.error || "Could not load approvals.");
  return data.data as T[];
}

function buildItems(purchases: PurchaseRecord[], closings: ClosingStockRecord[], transfers: TransferRecord[]): ApprovalItem[] {
  const items: ApprovalItem[] = [
    ...purchases
      .filter((purchase) => purchase.status === "Pending")
      .map((purchase) => ({
        key: `purchase-${purchase.purchaseId}`,
        kind: "purchase" as const,
        id: purchase.purchaseId,
        title: `Invoice ${purchase.invoice}`,
        location: purchase.warehouseName,
        submittedBy: purchase.createdBy,
        at: purchase.purchasedAt,
        details: `${purchase.vendor} · Total ${money(purchase.total)}`,
      })),
    ...closings
      .filter((closing) => closing.status === "Pending")
      .map((closing) => ({
        key: `closing-${closing.id}`,
        kind: "closing" as const,
        id: closing.id,
        title: closing.id,
        location: closing.warehouseName,
        submittedBy: closing.recordedBy,
        at: closing.recordedAt,
        details: `${closing.lines.length} products counted`,
        closing,
      })),
    ...transfers
      .filter((transfer) => transfer.status === "Pending")
      .map((transfer) => ({
        key: `transfer-${transfer.id}`,
        kind: "transfer" as const,
        id: transfer.id,
        title: transfer.challanNumber,
        location: `${transfer.fromWarehouseName} → ${transfer.toWarehouseName}`,
        submittedBy: transfer.recordedBy,
        at: transfer.transferredAt,
        details: `${money(transfer.totalQuantity)} units`,
      })),
  ];
  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export default function InventoryNotifications({ onStockChanged }: { onStockChanged: () => void }) {
  const [items, setItems] = useState<ApprovalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [viewingClosing, setViewingClosing] = useState<ClosingStockRecord | null>(null);
  const [lowStock, setLowStock] = useState<StockBalance[]>([]);
  const canDecide = ["admin", "it", "hr"].includes(localStorage.getItem("userRole") || "");

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [purchases, closings, transfers, stock] = await Promise.all([
        fetchRecords<PurchaseRecord>(kindPath.purchase),
        fetchRecords<ClosingStockRecord>(kindPath.closing),
        fetchRecords<TransferRecord>(kindPath.transfer),
        fetchRecords<StockBalance>("/api/inventory/purchases/stock"),
      ]);
      setItems(buildItems(purchases, closings, transfers));
      setLowStock(stock.filter((balance) => balance.quantity < LOW_STOCK_LIMIT).sort((a, b) => a.quantity - b.quantity));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load approvals.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  async function decide(item: ApprovalItem, decision: Decision) {
    const request = decisionRequest[item.kind][decision];
    setBusyKey(item.key);
    setActionError("");
    try {
      const response = await inventoryFetch(`${kindPath[item.kind]}/${encodeURIComponent(item.id)}/${request.action}`, {
        method: request.method,
      });
      if (redirectIfInventorySessionMissing(response)) return;
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setActionError(data?.error || `Could not ${decision} this request.`);
        return;
      }
      onStockChanged();
      await loadApprovals();
    } catch {
      setActionError("Could not reach the server. Try again.");
    } finally {
      setBusyKey("");
    }
  }

  if (viewingClosing) {
    return <InventoryClosingStockDetail record={viewingClosing} onBack={() => setViewingClosing(null)} />;
  }

  return (
    <section>
      <div className="mb-5 sm:mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Approvals</p>
        <h1 className="mt-2 flex items-center gap-3 text-2xl font-bold text-white sm:text-3xl">
          <Bell className="h-6 w-6 text-cyan-300" /> Notifications
        </h1>
        <p className="mt-1 text-sm text-slate-400">Purchases, closing counts and stock transfers waiting for approval.</p>
      </div>

      {loadError && (
        <p role="alert" className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {loadError}
        </p>
      )}
      {actionError && (
        <p role="alert" className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {actionError}
        </p>
      )}

      {!loading && lowStock.length > 0 && (
        <div className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 sm:p-5">
          <p className="font-semibold text-amber-300">Low stock: {lowStock.length} item{lowStock.length === 1 ? "" : "s"} below {LOW_STOCK_LIMIT}</p>
          <ul className="mt-3 divide-y divide-amber-500/20 text-sm">
            {lowStock.map((balance) => (
              <li key={`${balance.warehouseName}-${balance.productName}-${balance.variation}-${balance.unit}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-slate-200">
                <span>
                  {balance.productName} · {balance.variation || "—"} · {balance.unit || "—"}
                  <span className="text-slate-400"> · {balance.warehouseName}</span>
                </span>
                <span className="font-mono font-semibold text-amber-300">{balance.quantity}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading && <p className="py-12 text-center text-sm text-slate-500">Loading approvals...</p>}

      {!loading && items.length > 0 && (
        <ul className="space-y-3">
          {items.map((item) => (
            <ApprovalCard
              key={item.key}
              item={item}
              canDecide={canDecide}
              busy={busyKey === item.key}
              onDecide={decide}
              onView={setViewingClosing}
            />
          ))}
        </ul>
      )}

      {!loading && !items.length && !loadError && (
        <div className="rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-12 text-center text-slate-500">
          <Bell className="mx-auto mb-3 h-8 w-8 text-slate-500" />
          <p className="font-medium text-slate-300">No approvals waiting</p>
          <p className="mt-1 text-sm">New purchases, closing counts and transfers will appear here.</p>
        </div>
      )}
    </section>
  );
}

type ApprovalCardProps = {
  item: ApprovalItem;
  canDecide: boolean;
  busy: boolean;
  onDecide: (item: ApprovalItem, decision: Decision) => void;
  onView: (record: ClosingStockRecord) => void;
};

function ApprovalCard({ item, canDecide, busy, onDecide, onView }: ApprovalCardProps) {
  const actions = canDecide ? (
    <div className="flex shrink-0 gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={(event) => {
          event.stopPropagation();
          onDecide(item, "approve");
        }}
        className="border-emerald-900/70 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/70 hover:text-white"
      >
        <Check className="mr-2 h-4 w-4" /> Approve
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={(event) => {
          event.stopPropagation();
          onDecide(item, "reject");
        }}
        className="border-red-900/70 bg-red-950/40 text-red-300 hover:bg-red-900/70 hover:text-white"
      >
        <X className="mr-2 h-4 w-4" /> Reject
      </Button>
    </div>
  ) : (
    <p className="text-xs text-slate-500">Only admin, IT and HR can decide this request</p>
  );

  if (item.closing) {
    return (
      <li
        onClick={() => onView(item.closing!)}
        className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-3 text-sm shadow-lg backdrop-blur-sm hover:bg-slate-800/50"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-slate-200">
          <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-xs font-medium text-cyan-300">{kindLabel[item.kind]}</span>
          <span className="font-mono text-cyan-300">{item.title}</span>
          <span>{item.location}</span>
          <span className="text-slate-400">{item.submittedBy || "—"}</span>
          <span className="text-slate-400">{formatWhen(item.at)}</span>
        </div>
        {actions}
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-4 rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-lg backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-xs font-medium text-cyan-300">{kindLabel[item.kind]}</span>
          <span className="font-mono text-sm text-cyan-300">{item.title}</span>
        </div>
        <p className="text-sm text-slate-200">{item.location}</p>
        <p className="text-xs text-slate-400">
          {item.details} · Submitted by {item.submittedBy || "—"} · {formatWhen(item.at)}
        </p>
      </div>
      {actions}
    </li>
  );
}
