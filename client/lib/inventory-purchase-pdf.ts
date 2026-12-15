import { jsPDF } from "jspdf";

export type PurchasePdfRecord = {
  purchaseId: string;
  invoice: string;
  purchasedAt: string;
  createdAt?: string;
  warehouseName: string;
  vendor: string;
  status: string;
  createdBy?: string;
  approvedBy?: string;
  rejectedBy?: string;
  paymentMode?: string;
  gst?: string;
  pan?: string;
  remark?: string;
  attachments?: { originalName: string; url: string; size: number }[];
  total: number;
  items: {
    productName: string;
    category: string;
    variation: string;
    unit: string;
    price: number;
    quantity: number;
    total: number;
  }[];
};

const amount = (value: number) => `INR ${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dateTime = (value?: string) => value ? new Date(value).toLocaleString("en-IN") : "-";

export function exportPurchaseOrderPdf(purchaseOrPurchases: PurchasePdfRecord | PurchasePdfRecord[]) {
  const purchases = Array.isArray(purchaseOrPurchases) ? purchaseOrPurchases : [purchaseOrPurchases];
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 32;
  const contentWidth = pageWidth - margin * 2;
  const navy = [25, 45, 76] as const;
  const teal = [29, 163, 160] as const;
  const pale = [242, 246, 250] as const;
  const ink = [30, 41, 59] as const;
  const muted = [100, 116, 139] as const;
  let y = margin;

  const newPage = () => {
    doc.addPage();
    y = margin;
  };
  const ensureSpace = (height: number) => {
    if (y + height > pageHeight - margin) newPage();
  };
  const drawLabel = (label: string, x: number, top: number) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...muted);
    doc.text(label.toUpperCase(), x, top);
  };

  purchases.forEach((purchase, index) => {
    if (index > 0) newPage();

  doc.setFillColor(...navy);
  doc.roundedRect(margin, y, contentWidth, 100, 12, 12, "F");
  doc.setFillColor(...teal);
  doc.roundedRect(margin, y, 6, 100, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(25);
  doc.setTextColor(255, 255, 255);
  doc.text("PURCHASE ORDER", margin + 20, y + 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(218, 228, 241);
  doc.text("OFFICE PROCUREMENT  •  PURCHASE RECORD", margin + 20, y + 62);
  doc.setFontSize(8);
  doc.setTextColor(185, 200, 218);
  doc.text("PURCHASE ID", pageWidth - margin - 18, y + 28, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(purchase.purchaseId, pageWidth - margin - 18, y + 47, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(185, 200, 218);
  doc.text(`INVOICE ${purchase.invoice}`, pageWidth - margin - 18, y + 68, { align: "right" });
  y += 122;

  const summaryHeight = 62;
  const firstWidth = contentWidth * 0.31;
  const secondWidth = contentWidth * 0.31;
  const totalWidth = contentWidth - firstWidth - secondWidth;
  doc.setFillColor(...pale);
  doc.rect(margin, y, firstWidth, summaryHeight, "F");
  doc.rect(margin + firstWidth, y, secondWidth, summaryHeight, "F");
  doc.setFillColor(...navy);
  doc.rect(margin + firstWidth + secondWidth, y, totalWidth, summaryHeight, "F");
  drawLabel("Purchase status", margin + 12, y + 21);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  if (purchase.status === "Approved") doc.setTextColor(5, 122, 85);
  else doc.setTextColor(180, 83, 9);
  doc.text(purchase.status.toUpperCase(), margin + 12, y + 41);
  drawLabel("Order summary", margin + firstWidth + 12, y + 21);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...ink);
  doc.text(`${purchase.items.length} item${purchase.items.length === 1 ? "" : "s"}`, margin + firstWidth + 12, y + 41);
  drawLabel("Grand total", margin + firstWidth + secondWidth + 12, y + 21);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text(amount(purchase.total), margin + firstWidth + secondWidth + 12, y + 45);
  y += summaryHeight + 24;

  const drawSectionHeading = (label: string) => {
    ensureSpace(28);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...navy);
    doc.text(label.toUpperCase(), margin, y + 12);
    y += 24;
  };

  drawSectionHeading("Purchase details");
  const detailRows = [
    [
      ["Vendor", purchase.vendor],
      ["Warehouse", purchase.warehouseName],
      ["Payment mode", purchase.paymentMode || "-"],
      ["Invoice number", purchase.invoice],
    ],
    [
      ["Purchase date & time", dateTime(purchase.purchasedAt)],
      ["Recorded on", dateTime(purchase.createdAt)],
      [purchase.gst ? "GST number" : purchase.pan ? "PAN number" : "GST / PAN", purchase.gst || purchase.pan || "-"],
      ["Remark", purchase.remark || "-"],
    ],
    [
      ["Created by", purchase.createdBy || "-"],
      ["Approved by", purchase.approvedBy || "-"],
      ["Rejected by", purchase.rejectedBy || "-"],
      ["Bill document count", String(purchase.attachments?.length || 0)],
    ],
  ];
  const detailCellWidth = contentWidth / 4;
  detailRows.forEach((row) => {
    const valueLines = row.map(([, value]) => doc.splitTextToSize(value, detailCellWidth - 20) as string[]);
    const rowHeight = Math.max(48, ...valueLines.map((lines) => lines.length * 11 + 30));
    ensureSpace(rowHeight);
    row.forEach(([label, value], index) => {
      const x = margin + index * detailCellWidth;
      doc.setFillColor(...pale);
      doc.rect(x, y, detailCellWidth, rowHeight, "F");
      doc.setDrawColor(218, 226, 235);
      doc.rect(x, y, detailCellWidth, rowHeight, "S");
      drawLabel(label, x + 10, y + 16);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...ink);
      doc.text(valueLines[index], x + 10, y + 33);
    });
    y += rowHeight;
  });
  y += 24;

  drawSectionHeading("Items");
  const columns = [
    { label: "Product", width: contentWidth * 0.2 },
    { label: "Category", width: contentWidth * 0.15 },
    { label: "Variation", width: contentWidth * 0.15 },
    { label: "Unit", width: contentWidth * 0.1 },
    { label: "Price", width: contentWidth * 0.13 },
    { label: "Qty", width: contentWidth * 0.08 },
    { label: "Total", width: contentWidth * 0.19 },
  ];
  const drawItemsHeader = () => {
    doc.setFillColor(...navy);
    doc.rect(margin, y, contentWidth, 28, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    let x = margin;
    columns.forEach(({ label, width }) => {
      doc.text(label.toUpperCase(), x + 7, y + 18);
      x += width;
    });
    y += 28;
  };
  drawItemsHeader();
  purchase.items.forEach((item, index) => {
    const values = [item.productName, item.category, item.variation, item.unit, amount(item.price), String(item.quantity), amount(item.total)];
    const lines = values.map((value, column) => doc.splitTextToSize(value, columns[column].width - 12) as string[]);
    const rowHeight = Math.max(38, ...lines.map((cell) => cell.length * 10 + 12));
    if (y + rowHeight > pageHeight - 150) {
      newPage();
      drawItemsHeader();
    }
    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, "F");
    }
    doc.setDrawColor(218, 226, 235);
    doc.rect(margin, y, contentWidth, rowHeight, "S");
    let x = margin;
    lines.forEach((cellLines, column) => {
      doc.setFont("helvetica", column === 6 ? "bold" : "normal");
      doc.setFontSize(8);
      doc.setTextColor(...ink);
      doc.text(cellLines, x + 7, y + 20);
      x += columns[column].width;
    });
    y += rowHeight;
  });

  if (purchase.attachments?.length) {
    drawSectionHeading("Bill documents");
    purchase.attachments.forEach((attachment) => {
      const documentLine = `${attachment.originalName} (${Math.max(1, Math.round(attachment.size / 1024))} KB)`;
      const documentLines = doc.splitTextToSize(documentLine, contentWidth) as string[];
      const documentHeight = documentLines.length * 11 + 10;
      ensureSpace(documentHeight);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...ink);
      doc.text(documentLines, margin, y + 10);
      y += documentHeight;
    });
    y += 12;
  }

  const subtotal = purchase.items.reduce((sum, item) => sum + item.total, 0);
  const totalHeight = 82;
  ensureSpace(totalHeight + 20);
  const totalsWidth = contentWidth * 0.48;
  const totalsX = margin + contentWidth - totalsWidth;
  doc.setFillColor(...pale);
  doc.rect(totalsX, y, totalsWidth, totalHeight, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...muted);
  doc.text("Items subtotal", totalsX + 10, y + 19);
  doc.setTextColor(...ink);
  doc.text(amount(subtotal), totalsX + totalsWidth - 10, y + 19, { align: "right" });
  doc.setTextColor(...muted);
  doc.text("Tax / additional charges", totalsX + 10, y + 41);
  doc.setTextColor(...ink);
  const additional = purchase.total - subtotal;
  doc.text(additional ? amount(additional) : "Not specified", totalsX + totalsWidth - 10, y + 41, { align: "right" });
  doc.setFillColor(229, 244, 242);
  doc.rect(totalsX, y + 54, totalsWidth, 28, "F");
  doc.setDrawColor(...teal);
  doc.line(totalsX, y + 54, totalsX + totalsWidth, y + 54);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...ink);
  doc.text("GRAND TOTAL", totalsX + 10, y + 72);
  doc.text(amount(purchase.total), totalsX + totalsWidth - 10, y + 72, { align: "right" });
  y += totalHeight + 20;

  y += 30;
  ensureSpace(62);
  const signWidth = (contentWidth - 40) / 2;
  doc.setDrawColor(148, 163, 184);
  doc.line(margin, y, margin + signWidth, y);
  doc.line(margin + signWidth + 40, y, margin + contentWidth, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...muted);
  doc.text(`Prepared / Recorded By${purchase.createdBy ? `: ${purchase.createdBy}` : ""}`, margin + 5, y + 35);
  doc.text(`Authorized Signatory${purchase.approvedBy ? `: ${purchase.approvedBy}` : ""}`, margin + signWidth + 45, y + 35);
  });
  doc.save(purchases.length === 1 ? `purchase-${purchases[0].purchaseId}.pdf` : "purchases.pdf");
}
