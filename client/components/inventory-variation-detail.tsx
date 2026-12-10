import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate, formatQuantity } from "@/lib/inventory-variation";
import type { VariationListItem } from "@/components/inventory-variation-table";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 text-sm text-white">{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-700 bg-slate-900/50 p-5">
      <h2 className="mb-4 font-semibold text-white">{title}</h2>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</dl>
    </section>
  );
}

type Props = {
  item: VariationListItem;
  onBack: () => void;
};

export function VariationDetail({ item, onBack }: Props) {
  const { row, closingLine, latestClosing, baseline } = item;

  return (
    <section>
      <div className="mb-5 flex items-center gap-3 sm:mb-6">
        <Button type="button" variant="ghost" size="icon" onClick={onBack} className="text-slate-300 hover:bg-slate-800 hover:text-white" aria-label="Back to variation report">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Variation detail</p>
          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">{row.productName}</h1>
          <p className="mt-1 text-sm text-slate-400">{row.variation || "—"} {row.unit} · {item.warehouseName}</p>
        </div>
      </div>

      <div className="space-y-4">
        <Section title="Variation">
          <Field label="Variation ID"><span className="font-mono text-cyan-300">{row.variationId || "—"}</span></Field>
          <Field label="Product">{row.productName}</Field>
          <Field label="Category">{row.category || "—"}</Field>
          <Field label="Variation">{row.variation || "—"}</Field>
          <Field label="Unit">{row.unit || "—"}</Field>
          <Field label="Price">{row.price || "—"}</Field>
          <Field label="Warehouse">{item.warehouseName}</Field>
        </Section>

        <Section title="Dates and closing">
          <Field label="Last movement">{formatDate(row.lastMovedAt)}</Field>
          <Field label="Latest closing ID"><span className="font-mono">{latestClosing?.id || "—"}</span></Field>
          <Field label="Latest closing date">{latestClosing ? formatDate(latestClosing.recordedAt) : "—"}</Field>
          <Field label="Latest closing status">{latestClosing?.status || "—"}</Field>
          <Field label="Closing by">{latestClosing?.recordedBy || "—"}</Field>
          <Field label="Baseline closing">
            {baseline ? `${baseline.id} · ${formatDate(baseline.recordedAt)}` : "No approved closing"}
          </Field>
        </Section>

        <Section title="Stock movement">
          <Field label="Opening">{formatQuantity(row.opening)}</Field>
          <Field label="Purchases">+{formatQuantity(row.purchased)}</Field>
          <Field label="Transfers in">+{formatQuantity(row.transferIn)}</Field>
          <Field label="Transfers out">-{formatQuantity(row.transferOut)}</Field>
          <Field label="Expected">{formatQuantity(row.expected)}</Field>
          <Field label="Live stock">{formatQuantity(row.live)}</Field>
        </Section>

        <Section title="Latest closing count">
          {closingLine ? (
            <>
              <Field label="System quantity">{formatQuantity(closingLine.systemQuantity)}</Field>
              <Field label="Counted quantity">{formatQuantity(closingLine.countedQuantity)}</Field>
              <Field label="Difference">{closingLine.difference > 0 ? `+${formatQuantity(closingLine.difference)}` : formatQuantity(closingLine.difference)}</Field>
            </>
          ) : (
            <Field label="Count">Not counted in the latest closing</Field>
          )}
        </Section>
      </div>
    </section>
  );
}
