import AppNav from "@/components/Navigation";
import { Boxes } from "lucide-react";

export default function Inventory() {
  return (
    <div className="min-h-screen bg-slate-50">
      <AppNav />
      <div className="flex min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)]">
        <aside className="w-36 shrink-0 border-r border-slate-200 bg-white sm:w-60">
          <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-6 sm:px-6">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Boxes className="h-5 w-5" />
            </div>
            <span className="text-sm font-semibold text-slate-900">Inventory</span>
          </div>
          <nav aria-label="Inventory navigation" />
        </aside>
        <main className="min-w-0 flex-1" aria-label="Inventory content" />
      </div>
    </div>
  );
}
