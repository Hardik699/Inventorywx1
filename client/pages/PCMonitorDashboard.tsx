import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, ArrowLeft, Clock3, Copy, HardDrive, Monitor, Network, RefreshCw, Search, Server, UserRound, Users } from "lucide-react";
import AppNav from "@/components/Navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";

type PCStatus = {
  pcId: string;
  hostname?: string;
  ip?: string;
  user?: string;
  os?: string;
  cpu?: number;
  ramUsed?: number;
  ramTotal?: number;
  diskFree?: number;
  diskTotal?: number;
  uptimeHours?: number;
  appsToday?: Record<string, number>;
  netSentMB?: number;
  netRecvMB?: number;
  activeSec?: number;
  idleSec?: number;
  lastSeen?: string;
  online: boolean;
  never: boolean;
};

type HistoryRow = {
  pcId: string;
  date: string;
  hostname: string;
  user: string;
  activeSec: number;
  idleSec: number;
  apps: Record<string, number>;
  netSentMB: number;
  netRecvMB: number;
};

type MonitorData = {
  pcs: PCStatus[];
  offlineAfterMinutes: number;
  officeStart: string;
  officeEnd: string;
  agentConfigured: boolean;
};

type ReportData = {
  from: string;
  to: string;
  pcList: string[];
  rows: HistoryRow[];
};

const localDate = (date: Date) => {
  const adjusted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return adjusted.toISOString().slice(0, 10);
};
const today = localDate(new Date());
const weekAgo = localDate(new Date(Date.now() - 6 * 86_400_000));
const displayDuration = (seconds = 0) => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
};
const displayTime = (value?: string) => value ? new Date(value).toLocaleString() : "Never connected";
const formatGB = (value = 0) => `${value.toFixed(1)} GB`;

async function readApi<T>(path: string): Promise<T> {
  const response = await inventoryFetch(path);
  if (redirectIfInventorySessionMissing(response)) throw new Error("Your session has expired.");
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || "Could not load PC monitor data.");
  return result.data as T;
}

export default function PCMonitorDashboard() {
  const navigate = useNavigate();
  const [view, setView] = useState<"map" | "report">("map");
  const [monitor, setMonitor] = useState<MonitorData | null>(null);
  const [selectedPC, setSelectedPC] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [from, setFrom] = useState(weekAgo);
  const [to, setTo] = useState(today);
  const [pcFilter, setPcFilter] = useState("all");
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [error, setError] = useState("");
  const [setupPcId, setSetupPcId] = useState("PC-01");
  const [setupBaseUrl, setSetupBaseUrl] = useState(() =>
    ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? "" : window.location.origin,
  );
  const [setupCommand, setSetupCommand] = useState("");
  const [setupLoading, setSetupLoading] = useState(false);
  const [setupMessage, setSetupMessage] = useState("");

  const loadMonitor = useCallback(async () => {
    try {
      setMonitor(await readApi<MonitorData>("/api/pc-monitor/pcs"));
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load PC status.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReport = useCallback(async () => {
    if (from > to) {
      setError("Start date must not be after end date.");
      return;
    }
    setReportLoading(true);
    try {
      const query = new URLSearchParams({ from, to, ...(pcFilter !== "all" ? { pcId: pcFilter } : {}) });
      setReport(await readApi<ReportData>(`/api/pc-monitor/report?${query}`));
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load activity report.");
    } finally {
      setReportLoading(false);
    }
  }, [from, to, pcFilter]);

  useEffect(() => {
    const role = localStorage.getItem("userRole");
    if (localStorage.getItem("isAuthenticated") !== "true") {
      navigate("/login", { replace: true });
      return;
    }
    if (role !== "admin" && role !== "it") {
      navigate("/", { replace: true });
      return;
    }
    void loadMonitor();
    const interval = window.setInterval(() => {
      if (!document.hidden) void loadMonitor();
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [loadMonitor, navigate]);

  useEffect(() => {
    if (view === "report" && !report) void loadReport();
  }, [view, report, loadReport]);

  useEffect(() => {
    if (!selectedPC) {
      setHistory([]);
      return;
    }
    let active = true;
    readApi<HistoryRow[]>(`/api/pc-monitor/history/${encodeURIComponent(selectedPC)}`)
      .then((rows) => { if (active) setHistory(rows); })
      .catch((requestError) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Could not load PC history.");
      });
    return () => { active = false; };
  }, [selectedPC]);

  const pcs = monitor?.pcs ?? [];
  const onlineCount = pcs.filter((pc) => pc.online).length;
  const offlineCount = pcs.filter((pc) => !pc.never && !pc.online).length;
  const neverCount = pcs.filter((pc) => pc.never).length;
  const selected = pcs.find((pc) => pc.pcId === selectedPC);
  const reportRows = report?.rows ?? [];
  const totals = reportRows.reduce((sum, row) => ({
    active: sum.active + row.activeSec,
    idle: sum.idle + row.idleSec,
    network: sum.network + row.netSentMB + row.netRecvMB,
  }), { active: 0, idle: 0, network: 0 });

  const setQuickRange = (days: number) => {
    setTo(today);
    setFrom(localDate(new Date(Date.now() - days * 86_400_000)));
  };

  const generateSetupCommand = async () => {
    setSetupLoading(true);
    setSetupMessage("");
    setSetupCommand("");
    try {
      const response = await inventoryFetch("/api/pc-monitor/setup-command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pcId: setupPcId, baseUrl: setupBaseUrl.trim() }),
      });
      if (redirectIfInventorySessionMissing(response)) throw new Error("Your session has expired.");
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not create the setup command.");
      setSetupCommand(result.data.command as string);
      setSetupMessage(`New key created for ${setupPcId}. Generating another command for this PC will invalidate this one.`);
    } catch (requestError) {
      setSetupMessage(requestError instanceof Error ? requestError.message : "Could not create the setup command.");
    } finally {
      setSetupLoading(false);
    }
  };

  const copySetupCommand = async () => {
    await navigator.clipboard.writeText(setupCommand);
    setSetupMessage("Command copied. Run it in PowerShell on the selected PC.");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-deep-900 via-blue-deep-800 to-slate-900">
      <AppNav />
      <main className="mx-auto w-full max-w-7xl space-y-6 px-3 py-6 sm:px-6 sm:py-8 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate("/deshbord")} aria-label="Back to IT dashboard" className="text-slate-300 hover:bg-slate-800 hover:text-white"><ArrowLeft className="h-5 w-5" /></Button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">IT dashboard</p>
              <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">PC Monitor</h1>
              <p className="mt-1 text-sm text-slate-400">Office PC status, activity, and network history</p>
            </div>
          </div>
          <Button type="button" variant="outline" onClick={() => void loadMonitor()} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
        </header>

        <section className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-xl sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <h2 className="font-semibold text-white">Connect an office PC</h2>
              <p className="mt-1 text-sm text-slate-400">Use the HTTPS app address reachable from the office PC—not localhost. The installer may open briefly; the agent itself runs hidden and starts automatically when this Windows user signs in.</p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="space-y-2 text-sm text-slate-300">PC<Select value={setupPcId} onValueChange={(value) => { setSetupPcId(value); setSetupCommand(""); setSetupMessage(""); }}><SelectTrigger className="w-32 border-slate-600 bg-slate-950/60 text-white"><SelectValue /></SelectTrigger><SelectContent className="border-slate-700 bg-slate-900 text-white">{Array.from({ length: 24 }, (_, index) => `PC-${String(index + 1).padStart(2, "0")}`).map((pcId) => <SelectItem key={pcId} value={pcId}>{pcId}</SelectItem>)}</SelectContent></Select></label>
              <label className="w-full space-y-2 text-sm text-slate-300 sm:w-72">Reachable HTTPS app address<Input type="url" value={setupBaseUrl} onChange={(event) => { setSetupBaseUrl(event.target.value); setSetupCommand(""); setSetupMessage(""); }} placeholder="Paste the app's HTTPS address" className="border-slate-600 bg-slate-950/60 text-white" /></label>
              <Button type="button" onClick={() => void generateSetupCommand()} disabled={setupLoading} className="bg-emerald-500 text-slate-950 hover:bg-emerald-400">{setupLoading ? "Generating…" : "Generate command"}</Button>
            </div>
          </div>
          {setupMessage && <p role="status" className="mt-3 text-sm text-slate-300">{setupMessage}</p>}
          {setupCommand && <div className="mt-3 space-y-2"><textarea readOnly value={setupCommand} aria-label="Windows setup command" className="min-h-24 w-full resize-y rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-emerald-200" /><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-amber-200">This command contains a private PC key. Share it only with the person setting up this PC.</p><Button type="button" variant="outline" onClick={() => void copySetupCommand()} className="border-slate-600 text-slate-200"><Copy className="mr-2 h-4 w-4" />Copy command</Button></div><p className="text-sm text-slate-300">On <strong>{setupPcId}</strong>, open CMD or PowerShell, paste the copied command, and press Enter. After “Installed PC Monitor agent” appears, close that installer window; the agent continues hidden in the background and starts again at Windows sign-in.</p></div>}
        </section>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="PC monitor views">
          <Button role="tab" aria-selected={view === "map"} onClick={() => setView("map")} className={view === "map" ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400" : "border border-slate-700 bg-slate-900/60 text-slate-300 hover:bg-slate-800"}><Monitor className="mr-2 h-4 w-4" />Office Map</Button>
          <Button role="tab" aria-selected={view === "report"} onClick={() => setView("report")} className={view === "report" ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400" : "border border-slate-700 bg-slate-900/60 text-slate-300 hover:bg-slate-800"}><Activity className="mr-2 h-4 w-4" />Activity Report</Button>
        </div>

        {error && <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{error}</p>}
        {monitor && !monitor.agentConfigured && <p role="status" className="rounded-lg border border-amber-700/50 bg-amber-950/30 px-4 py-3 text-sm text-amber-200">No PCs are enrolled yet. Choose a PC above and generate its setup command to start sending live data.</p>}

        {view === "map" ? (
          <>
            <section className="grid gap-3 sm:grid-cols-3">
              <SummaryCard label="Online" value={String(onlineCount)} icon={<Monitor className="h-4 w-4" />} tone="text-emerald-300" />
              <SummaryCard label="Offline" value={String(offlineCount)} icon={<Activity className="h-4 w-4" />} tone="text-red-300" />
              <SummaryCard label="Not connected" value={String(neverCount)} icon={<Users className="h-4 w-4" />} tone="text-slate-300" />
            </section>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
              <section className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-xl sm:p-5">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div><h2 className="font-semibold text-white">Office PC Map</h2><p className="mt-1 text-xs text-slate-400">Offline after {monitor?.offlineAfterMinutes ?? 11} minutes without a heartbeat.</p></div>
                  <Badge variant="outline" className="border-slate-600 text-slate-300">{monitor?.officeStart ?? "09:30"}–{monitor?.officeEnd ?? "18:30"}</Badge>
                </div>
                {loading ? <p className="py-10 text-center text-sm text-slate-400">Loading PC status…</p> : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
                    {pcs.map((pc) => <button key={pc.pcId} type="button" onClick={() => setSelectedPC(pc.pcId)} aria-pressed={selectedPC === pc.pcId} className={`min-w-0 rounded-lg border p-3 text-left transition-colors ${selectedPC === pc.pcId ? "border-cyan-400 bg-cyan-950/50" : pc.online ? "border-emerald-700/70 bg-emerald-950/20 hover:bg-emerald-950/40" : pc.never ? "border-slate-700 bg-slate-950/30 hover:bg-slate-800/60" : "border-red-800/70 bg-red-950/20 hover:bg-red-950/40"}`}>
                      <div className="flex items-center justify-between gap-2"><span className="font-mono text-sm font-semibold text-white">{pc.pcId}</span><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${pc.online ? "bg-emerald-400" : pc.never ? "bg-slate-500" : "bg-red-400"}`} /></div>
                      <p className="mt-2 truncate text-xs text-slate-300">{pc.hostname || (pc.never ? "Not connected" : "Offline")}</p>
                      <p className="mt-1 truncate text-[11px] text-slate-500">{pc.user || (pc.lastSeen ? displayTime(pc.lastSeen) : "No heartbeat yet")}</p>
                    </button>)}
                  </div>
                )}
              </section>

              <section className="min-w-0 rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-xl sm:p-5">
                {!selected ? <div className="flex min-h-48 flex-col items-center justify-center text-center"><Search className="h-6 w-6 text-slate-500" /><p className="mt-3 text-sm text-slate-300">Select a PC tile to view live details and its daily history.</p></div> : (
                  <>
                    <div className="flex items-start justify-between gap-3"><div><h2 className="font-mono text-lg font-bold text-white">{selected.pcId}</h2><p className="mt-1 text-sm text-slate-400">{selected.hostname || "No hostname"}</p></div><Badge className={selected.online ? "bg-emerald-600 text-white" : selected.never ? "bg-slate-600 text-white" : "bg-red-700 text-white"}>{selected.online ? "Online" : selected.never ? "Not connected" : "Offline"}</Badge></div>
                    <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-xs">
                      <Detail label="User" value={selected.user || "No one logged in"} icon={<UserRound className="h-3.5 w-3.5" />} />
                      <Detail label="IP address" value={selected.ip || "-"} icon={<Network className="h-3.5 w-3.5" />} />
                      <Detail label="Last seen" value={selected.lastSeen ? displayTime(selected.lastSeen) : "Never"} icon={<Clock3 className="h-3.5 w-3.5" />} />
                      <Detail label="Operating system" value={selected.os || "-"} icon={<Server className="h-3.5 w-3.5" />} />
                      <Detail label="CPU" value={`${selected.cpu ?? 0}%`} icon={<Activity className="h-3.5 w-3.5" />} />
                      <Detail label="Uptime" value={`${selected.uptimeHours ?? 0} hours`} icon={<Clock3 className="h-3.5 w-3.5" />} />
                      <Detail label="RAM" value={`${formatGB(selected.ramUsed)} / ${formatGB(selected.ramTotal)}`} icon={<Activity className="h-3.5 w-3.5" />} />
                      <Detail label="Disk C:" value={`${formatGB(Math.max(0, (selected.diskTotal ?? 0) - (selected.diskFree ?? 0)))} / ${formatGB(selected.diskTotal)}`} icon={<HardDrive className="h-3.5 w-3.5" />} />
                    </dl>
                    <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                      <MiniStat label="Worked" value={displayDuration(selected.activeSec)} />
                      <MiniStat label="Idle" value={displayDuration(selected.idleSec)} />
                      <MiniStat label="Network" value={`${((selected.netSentMB ?? 0) + (selected.netRecvMB ?? 0)).toFixed(0)} MB`} />
                    </div>
                    <h3 className="mt-5 text-sm font-semibold text-white">App usage today</h3>
                    {Object.entries(selected.appsToday || {}).sort((a, b) => b[1] - a[1]).slice(0, 8).length ? <ul className="mt-2 space-y-1">{Object.entries(selected.appsToday || {}).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([app, seconds]) => <li key={app} className="flex justify-between gap-3 text-xs text-slate-300"><span className="truncate">{app}</span><span className="shrink-0 text-slate-400">{displayDuration(seconds)}</span></li>)}</ul> : <p className="mt-2 text-xs text-slate-500">No app activity recorded.</p>}
                    <h3 className="mt-5 text-sm font-semibold text-white">Recent daily history</h3>
                    {history.length ? <div className="mt-2 space-y-2">{history.slice(0, 5).map((row) => <div key={row.date} className="grid grid-cols-3 gap-2 rounded-md bg-slate-950/50 p-2 text-[11px]"><span className="text-slate-300">{row.date}</span><span className="text-emerald-300">{displayDuration(row.activeSec)}</span><span className="text-amber-300">{displayDuration(row.idleSec)}</span></div>)}</div> : <p className="mt-2 text-xs text-slate-500">No saved history for this PC yet.</p>}
                  </>
                )}
              </section>
            </div>
          </>
        ) : (
          <>
            <section className="grid gap-3 rounded-xl border border-slate-700 bg-slate-900/50 p-4 sm:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-2 text-sm text-slate-300">From<Input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} className="border-slate-600 bg-slate-950/60 text-white [color-scheme:dark]" /></label>
              <label className="space-y-2 text-sm text-slate-300">To<Input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} className="border-slate-600 bg-slate-950/60 text-white [color-scheme:dark]" /></label>
              <label className="space-y-2 text-sm text-slate-300">PC<Select value={pcFilter} onValueChange={setPcFilter}><SelectTrigger className="border-slate-600 bg-slate-950/60 text-white"><SelectValue /></SelectTrigger><SelectContent className="border-slate-700 bg-slate-900 text-white"><SelectItem value="all">All PCs</SelectItem>{(monitor?.pcs ?? []).map((pc) => <SelectItem key={pc.pcId} value={pc.pcId}>{pc.pcId}</SelectItem>)}</SelectContent></Select></label>
              <div className="flex flex-wrap items-end gap-2"><Button type="button" onClick={() => void loadReport()} disabled={reportLoading} className="bg-emerald-500 text-slate-950 hover:bg-emerald-400">{reportLoading ? "Loading…" : "Apply filters"}</Button><Button type="button" variant="outline" onClick={() => { setQuickRange(0); }} className="border-slate-600 text-slate-300">Today</Button><Button type="button" variant="outline" onClick={() => { setQuickRange(6); }} className="border-slate-600 text-slate-300">7 days</Button><Button type="button" variant="outline" onClick={() => { setQuickRange(29); }} className="border-slate-600 text-slate-300">30 days</Button></div>
            </section>
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard label="Total worked" value={displayDuration(totals.active)} icon={<Activity className="h-4 w-4" />} tone="text-emerald-300" />
              <SummaryCard label="Total idle" value={displayDuration(totals.idle)} icon={<Clock3 className="h-4 w-4" />} tone="text-amber-300" />
              <SummaryCard label="Total network data" value={`${totals.network.toFixed(0)} MB`} icon={<Network className="h-4 w-4" />} tone="text-cyan-300" />
              <SummaryCard label="Records" value={String(reportRows.length)} icon={<Users className="h-4 w-4" />} tone="text-violet-300" />
            </section>
            <section className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl">
              <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">PC</th><th className="px-4 py-3">User</th><th className="px-4 py-3">Worked</th><th className="px-4 py-3">Idle</th><th className="px-4 py-3">Network</th><th className="px-4 py-3">Top app</th></tr></thead>
                <tbody className="divide-y divide-slate-700/80">{reportRows.map((row) => { const topApp = Object.entries(row.apps || {}).sort((a, b) => b[1] - a[1])[0]; return <tr key={`${row.pcId}-${row.date}`} className="text-slate-200"><td className="px-4 py-3">{row.date}</td><td className="px-4 py-3 font-mono">{row.pcId}</td><td className="px-4 py-3">{row.user || "-"}</td><td className="px-4 py-3">{displayDuration(row.activeSec)}</td><td className="px-4 py-3">{displayDuration(row.idleSec)}</td><td className="px-4 py-3">{(row.netSentMB + row.netRecvMB).toFixed(0)} MB</td><td className="px-4 py-3">{topApp ? `${topApp[0]} (${displayDuration(topApp[1])})` : "-"}</td></tr>; })}</tbody>
              </table></div>
              {!reportLoading && !reportRows.length && <p className="p-8 text-center text-sm text-slate-400">No PC history for this date range.</p>}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function SummaryCard({ label, value, icon, tone }: { label: string; value: string; icon: React.ReactNode; tone: string }) {
  return <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-900/50 p-4"><div><p className="text-xs uppercase tracking-wide text-slate-400">{label}</p><p className="mt-2 text-xl font-bold text-white">{value}</p></div><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800 ${tone}`}>{icon}</span></div>;
}

function Detail({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return <div className="min-w-0"><dt className="flex items-center gap-1.5 text-slate-500">{icon}{label}</dt><dd className="mt-1 break-words text-slate-200">{value}</dd></div>;
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-md bg-slate-950/50 p-2"><p className="text-[10px] text-slate-500">{label}</p><p className="mt-1 truncate text-xs font-semibold text-white">{value}</p></div>;
}
