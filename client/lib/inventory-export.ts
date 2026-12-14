import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";

export type ExportTable = {
  headers: string[];
  rows: (string | number)[][];
};

export type ExportSheet = { name: string; table: ExportTable };

export type ExportPdfOptions = {
  filename: string;
  title: string;
  meta?: string[];
  table: ExportTable;
  footer?: string[];
};

const dateStamp = () => new Date().toISOString().slice(0, 10);

export function exportExcel(baseName: string, sheets: ExportSheet[]) {
  const workbook = XLSX.utils.book_new();
  sheets.forEach(({ name, table }) => {
    const sheet = XLSX.utils.aoa_to_sheet([table.headers, ...table.rows]);
    XLSX.utils.book_append_sheet(workbook, sheet, name.slice(0, 31));
  });
  XLSX.writeFile(workbook, `${baseName}-${dateStamp()}.xlsx`);
}

const MARGIN = 36;
const LINE_HEIGHT = 11;
const FONT_SIZE = 8;

export function exportPdf({ filename, title, meta = [], table, footer = [] }: ExportPdfOptions) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const usableWidth = pageWidth - MARGIN * 2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(title, MARGIN, MARGIN + 6);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  let y = MARGIN + 24;
  meta.forEach((line) => {
    doc.text(line, MARGIN, y);
    y += 13;
  });
  y += 8;

  const weights = table.headers.map((header, column) => {
    const longest = Math.max(
      header.length,
      ...table.rows.map((row) => String(row[column] ?? "").length),
    );
    return Math.min(Math.max(longest, 6), 32);
  });
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const widths = weights.map((weight) => (usableWidth * weight) / weightSum);

  const drawHeader = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(FONT_SIZE);
    doc.setFillColor(30, 41, 59);
    doc.setTextColor(255, 255, 255);
    const cells = table.headers.map((header, column) => doc.splitTextToSize(header, widths[column] - 8) as string[]);
    const height = Math.max(...cells.map((lines) => lines.length)) * LINE_HEIGHT + 8;
    doc.rect(MARGIN, y, usableWidth, height, "F");
    let x = MARGIN;
    cells.forEach((lines, column) => {
      doc.text(lines, x + 4, y + 11);
      x += widths[column];
    });
    y += height;
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "normal");
  };

  drawHeader();
  table.rows.forEach((row, rowIndex) => {
    doc.setFontSize(FONT_SIZE);
    const cells = row.map((value, column) => doc.splitTextToSize(String(value ?? ""), widths[column] - 8) as string[]);
    const height = Math.max(...cells.map((lines) => lines.length)) * LINE_HEIGHT + 8;
    if (y + height > pageHeight - MARGIN) {
      doc.addPage();
      y = MARGIN;
      drawHeader();
    }
    if (rowIndex % 2 === 1) {
      doc.setFillColor(241, 245, 249);
      doc.rect(MARGIN, y, usableWidth, height, "F");
    }
    let x = MARGIN;
    cells.forEach((lines, column) => {
      doc.text(lines, x + 4, y + 11);
      x += widths[column];
    });
    y += height;
  });

  if (footer.length) {
    y += 14;
    doc.setFont("helvetica", "bold");
    footer.forEach((line) => {
      if (y > pageHeight - MARGIN) {
        doc.addPage();
        y = MARGIN;
      }
      doc.text(line, pageWidth - MARGIN, y, { align: "right" });
      y += 14;
    });
  }

  doc.save(`${filename}-${dateStamp()}.pdf`);
}

export const formatAmountForExport = (value: number) =>
  value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatQuantityForExport = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
