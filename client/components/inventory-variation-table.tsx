import { Fragment, useMemo, useState, type ReactNode } from "react";
import { TablePagination, usePagination } from "@/components/inventory-pagination";
import {
  formatDifference,
  formatQuantity,
  type VariationWarehouse,
} from "@/components/inventory-variation-card";

type Props = {
  warehouses: VariationWarehouse[];
};

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString("en-IN") : "—";
}

function DetailItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 text-sm text-white">{children}</dd>
    </div>
  );
}

export function VariationTable({ warehouses }: Props) {
  const rows = useMemo(
    () =>
      warehouses.flatMap((warehouse) =>
        warehouse.variations.map((row) => {
          const closingLine =
            warehouse.latestClosing?.lines.find(
              (line) => line.productName === row.productName && line.variation === row.variation && line.unit === row.unit,
            ) ?? null;
          return {
            ...row,
            rowKey: `${warehouse.warehouseId}|${row.productId}|${row.variation}|${row.unit}`,
            warehouseName: warehouse.warehouseName,
            latestClosing: warehouse.latestClosing,
            baseline: warehouse.baseline,
            closingLine,
          };
        }),
      ),
    [warehouses],
  );
  const pager = usePagination(rows);
  const [openKey, setOpenKey] = useState<string | null>(null);

  if (!rows.length) {
    return <p className="rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-8 text-center text-sm text-slate-500">No variations for this warehouse.</p>;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="px-4 py-3">Variation ID</th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Variation</th>
              <th className="px-4 py-3">Warehouse</th>
              <th className="px-4 py-3">Last movement</th>
              <th className="px-4 py-3 text-right">Live stock</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/80">
            {pager.pageItems.map((row) => {
              const isOpen = openKey === row.rowKey;
              return (
                <Fragment key={row.rowKey}>
                  <tr
                    onClick={() => setOpenKey(isOpen ? null : row.rowKey)}
                    className="cursor-pointer text-slate-200 hover:bg-slate-800/40"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-cyan-300">{row.variationId || "—"}</td>
                    <td className="px-4 py-3 font-medium text-white">{row.productName}</td>
                    <td className="px-4 py-3">{row.variation || "—"} {row.unit}</td>
                    <td className="px-4 py-3 text-slate-300">{row.warehouseName}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-300">{formatDate(row.lastMovedAt)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-white">{formatQuantity(row.live)}</td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-slate-950/40">
                      <td colSpan={6} className="px-4 py-4">
                        <dl className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
                          <DetailItem label="Variation ID">{row.variationId || "—"}</DetailItem>
                          <DetailItem label="Product">{row.productName}</DetailItem>
                          <DetailItem label="Category">{row.category || "—"}</DetailItem>
                          <DetailItem label="Variation">{row.variation || "—"} {row.unit}</DetailItem>
                          <DetailItem label="Price">{row.price || "—"}</DetailItem>
                          <DetailItem label="Warehouse">{row.warehouseName}</DetailItem>
                          <DetailItem label="Last movement">{formatDate(row.lastMovedAt)}</DetailItem>
                          <DetailItem label="Opening">{formatQuantity(row.opening)}</DetailItem>
                          <DetailItem label="Purchases">+{formatQuantity(row.purchased)}</DetailItem>
                          <DetailItem label="Transfers in">+{formatQuantity(row.transferIn)}</DetailItem>
                          <DetailItem label="Transfers out">-{formatQuantity(row.transferOut)}</DetailItem>
                          <DetailItem label="Expected">{formatQuantity(row.expected)}</DetailItem>
                          <DetailItem label="Live stock">{formatQuantity(row.live)}</DetailItem>
                          <DetailItem label="Baseline closing">
                            {row.baseline ? `${row.baseline.id} · ${formatDate(row.baseline.recordedAt)}` : "No approved closing"}
                          </DetailItem>
                          <DetailItem label="Latest closing">
                            {row.latestClosing ? `${row.latestClosing.id} · ${formatDate(row.latestClosing.recordedAt)} · ${row.latestClosing.status}` : "—"}
                          </DetailItem>
                          <DetailItem label="Counted in latest closing">
                            {row.closingLine
                              ? `${formatQuantity(row.closingLine.countedQuantity)} (system ${formatQuantity(row.closingLine.systemQuantity)}, difference ${formatDifference(row.closingLine.difference)})`
                              : "Not counted"}
                          </DetailItem>
                        </dl>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <TablePagination pager={pager} />
    </div>
  );
}
