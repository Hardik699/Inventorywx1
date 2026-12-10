import AppNav from "@/components/Navigation";
import { Boxes } from "lucide-react";

export default function Inventory() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-deep-900 via-blue-deep-800 to-slate-900">
      <AppNav />
      <div className="flex min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)]">
        <aside className="w-36 shrink-0 border-r border-slate-700 bg-slate-900/50 backdrop-blur-sm sm:w-60">
          <div className="flex items-center gap-3 border-b border-slate-700 px-4 py-6 sm:px-6">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-400">
              <Boxes className="h-5 w-5" />
            </div>
            <span className="text-sm font-semibold text-white">Inventory</span>
          </div>
          <nav aria-label="Inventory navigation" />
        </aside>
        <main className="min-w-0 flex-1" aria-label="Inventory content" />
      </div>
    </div>
  );
}
