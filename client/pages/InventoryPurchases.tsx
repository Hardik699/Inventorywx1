import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, FileSpreadsheet, FileText, History, Pencil, Plus, ShoppingCart, Trash2, X } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { InventoryDateRangePicker, dateRangeKeys, localDateKey } from "@/components/inventory-date-range-picker";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";
import { nextVariationId } from "@/lib/inventory-variation";
import { exportExcel } from "@/lib/inventory-export";
import { exportPurchaseOrderPdf } from "@/lib/inventory-purchase-pdf";
import { Input } from "@/components/ui/input";
import { TablePagination, usePagination } from "@/components/inventory-pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type PurchaseVariation = {
  id: string;
  preset: string;
  unit: string;
  price: string;
};

type PurchaseProduct = {
  id: string;
  name: string;
  category: string;
  variations: PurchaseVariation[];
};

type PurchaseWarehouse = {
  id: string;
  name: string;
  address: string;
};

type PurchaseLine = {
  id: string;
  productId: string;
  query: string;
  isNewProduct: boolean;
  category: string;
  customCategory: string;
  variationId: string;
  newVariation: boolean;
  variationName: string;
  unit: string;
  price: string;
  quantity: string;
};

type SavedPurchaseLine = {
  productId: string;
  productName: string;
  category: string;
  variation: string;
  unit: string;
  price: number;
  quantity: number;
  total: number;
};

type Purchase = {
  id: string;
  purchaseId: string;
  warehouseId: string;
  warehouseName: string;
  vendor: string;
  invoice: string;
  purchasedAt: string;
  createdAt?: string;
  items: SavedPurchaseLine[];
  total: number;
  gst?: string;
  pan?: string;
  paymentMode?: string;
  remark?: string;
  attachments?: { originalName: string; filename: string; url: string; size: number }[];
  status: "Pending" | "Approved";
  createdBy?: string;
  approvedBy?: string;
  rejectedBy?: string;
  activity?: { action: PurchaseLog["action"]; actor: string; timestamp: string; summary: string[] }[];
};

type PurchaseLog = {
  id: string;
  purchaseId: string;
  action: "created" | "updated" | "deleted" | "approved";
  invoice: string;
  actor: string;
  timestamp: string;
  summary: string[];
};

const purchaseStorageKey = "inventory-purchases";
const inputClass =
  "border-slate-600 bg-slate-950/60 text-white placeholder:text-slate-500";
const nativeSelectClass =
  "h-10 w-full rounded-md border border-slate-600 bg-slate-950/60 px-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20";
const paymentModes = ["Cash", "UPI", "Cheque", "Bank Transfer", "NEFT", "RTGS", "IMPS", "Debit Card", "Credit Card", "Net Banking", "Wallet", "Credit", "Other"];
const selectClass =
  "h-10 w-full border-slate-600 bg-slate-950/60 text-white focus:ring-cyan-500/20";

function uniquePurchaseAttachments(attachments: NonNullable<Purchase["attachments"]>) {
  const seen = new Set<string>();
  return attachments.filter((attachment) => {
    const key = `${attachment.originalName.trim().toLowerCase()}-${attachment.size}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function localDateTime() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

function createLine(): PurchaseLine {
  return {
    id: `${Date.now()}-${Math.random()}`,
    productId: "",
    query: "",
    isNewProduct: false,
    category: "",
    customCategory: "",
    variationId: "",
    newVariation: false,
    variationName: "",
    unit: "",
    price: "",
    quantity: "1",
  };
}

async function inventoryRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await inventoryFetch(`/api/inventory/purchases${path}`, {
    ...init,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  if (redirectIfInventorySessionMissing(response)) throw new Error("Sign in again to continue.");
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || "Purchase request failed.");
  return result.data as T;
}

function asPurchase(record: any): Purchase {
  return { ...record, id: record.purchaseId, purchaseId: record.purchaseId };
}

async function uploadPurchaseAttachments(purchaseId: string, files: File[]): Promise<Purchase> {
  const body = new FormData();
  files.forEach((file) => body.append("files", file));
  const response = await inventoryFetch(`/api/inventory/purchases/${purchaseId}/attachments`, {
    method: "POST",
    credentials: "same-origin",
    body,
  });
  if (redirectIfInventorySessionMissing(response)) throw new Error("Sign in again to continue.");
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || "Could not upload attachments.");
  return asPurchase(result.data);
}

function formatAmount(value: number) {
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

type Props = {
  products: PurchaseProduct[];
  warehouses: PurchaseWarehouse[];
  categories: string[];
  units: string[];
  vendors: string[];
  onVendorsChange: (vendors: string[]) => void;
  onSaveProducts: (
    changes: { product: PurchaseProduct; before: PurchaseProduct | null }[],
    categories: string[],
  ) => void;
  onStockUpdated: () => void;
};

export default function InventoryPurchases({
  products,
  warehouses,
  categories,
  units,
  vendors,
  onVendorsChange,
  onSaveProducts,
  onStockUpdated,
}: Props) {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loadingPurchases, setLoadingPurchases] = useState(true);
  const [savingPurchase, setSavingPurchase] = useState(false);
  const [view, setView] = useState<"list" | "form" | "detail" | "logs">("list");
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string | null>(null);
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);
  const [purchaseLogs, setPurchaseLogs] = useState<PurchaseLog[]>([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [vendor, setVendor] = useState("");
  const [newVendor, setNewVendor] = useState("");
  const [invoice, setInvoice] = useState("");
  const [gstPan, setGstPan] = useState("");
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [remark, setRemark] = useState("");
  const [attachmentFiles, setAttachmentFiles] = useState<File[]>([]);
  const [purchasedAt, setPurchasedAt] = useState(localDateTime);
  const [lines, setLines] = useState<PurchaseLine[]>([createLine()]);
  const [openSuggestionLineId, setOpenSuggestionLineId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [dateRange, setDateRange] = useState<DateRange | undefined>();

  const openPurchaseAttachment = async (purchaseId: string, filename: string) => {
    const preview = window.open("about:blank", "_blank");
    if (!preview) {
      setError("Allow pop-ups to open the bill document.");
      return;
    }

    try {
      const response = await inventoryFetch(`/api/inventory/purchases/${encodeURIComponent(purchaseId)}/attachments/${encodeURIComponent(filename)}`);
      if (redirectIfInventorySessionMissing(response)) {
        preview.close();
        return;
      }
      if (!response.ok) throw new Error("Could not open bill document.");
      preview.location.href = URL.createObjectURL(await response.blob());
    } catch {
      preview.close();
      setError("Could not open the bill document.");
    }
  };

  const removePurchaseAttachment = async (purchaseId: string, filename: string) => {
    if (!window.confirm("Remove this bill document?")) return;

    try {
      const updated = asPurchase(await inventoryRequest<any>(`/${encodeURIComponent(purchaseId)}/attachments/${encodeURIComponent(filename)}`, { method: "DELETE" }));
      setPurchases((current) => current.map((purchase) => purchase.purchaseId === purchaseId ? updated : purchase));
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not remove the bill document.");
    }
  };

  const loadPurchases = async () => {
    setLoadingPurchases(true);
    try {
      const legacy = readStored<any[]>(purchaseStorageKey, []);
      const data = legacy.length
        ? await inventoryRequest<any[]>("/migrate", {
            method: "POST",
            body: JSON.stringify(legacy.map(({ id, status, ...purchase }) => ({ id, status, purchase }))),
          })
        : await inventoryRequest<any[]>("");
      setPurchases(data.map(asPurchase));
      if (legacy.length) localStorage.removeItem(purchaseStorageKey);
      const activity = await inventoryRequest<PurchaseLog[]>("/activity");
      setPurchaseLogs(activity.map((entry: any, index) => ({ ...entry, id: String(entry._id || `${entry.purchaseId}-${index}`), timestamp: new Date(entry.timestamp).toISOString() })));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load purchases.");
    } finally {
      setLoadingPurchases(false);
    }
  };

  useEffect(() => { void loadPurchases(); }, []);

  const resetForm = () => {
    setEditingPurchaseId(null);
    setWarehouseId("");
    setVendor("");
    setNewVendor("");
    setInvoice("");
    setGstPan("");
    setPaymentMode("Cash");
    setRemark("");
    setAttachmentFiles([]);
    setPurchasedAt(localDateTime());
    setLines([createLine()]);
    setError("");
    setView("form");
  };

  const updateLine = (id: string, changes: Partial<PurchaseLine>) => {
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...changes } : line)),
    );
  };

  const setProductQuery = (lineId: string, value: string) => {
    const match = products.find((item) => item.name === value);
    const firstVariation = match?.variations[0];
    updateLine(lineId, match ? {
      query: value,
      productId: match.id,
      isNewProduct: false,
      category: match.category,
      variationId: firstVariation?.id || "",
      newVariation: false,
      variationName: "",
      unit: firstVariation?.unit || units[0] || "",
      price: firstVariation?.price || "",
    } : {
      query: value,
      productId: "",
      isNewProduct: true,
      category: "",
      customCategory: "",
      variationId: "",
      newVariation: true,
      variationName: "",
      unit: "",
      price: "",
    });
  };

  useEffect(() => {
    const missing = [...new Set(purchases.map((purchase) => purchase.vendor))].filter(
      (name) => name && !vendors.some((existing) => existing.toLowerCase() === name.toLowerCase()),
    );
    if (missing.length) onVendorsChange([...vendors, ...missing]);
  }, [purchases, vendors, onVendorsChange]);

  const addVendor = () => {
    const value = newVendor.trim();
    if (!value) return;
    if (vendors.some((existing) => existing.toLowerCase() === value.toLowerCase())) {
      setError("This vendor already exists.");
      return;
    }
    onVendorsChange([...vendors, value]);
    setVendor(value);
    setNewVendor("");
    setError("");
  };

  const savePurchase = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const complete = lines.length > 0 && lines.every((line) => {
      const hasProduct = line.isNewProduct
        ? line.query.trim() && (line.category === "__new_category" ? line.customCategory.trim() : line.category)
        : line.productId;
      const hasVariation = line.newVariation || line.isNewProduct
        ? line.variationName.trim()
        : line.variationId;
      return (
        hasProduct &&
        hasVariation &&
        line.unit &&
        Number(line.quantity) > 0 &&
        Number.isFinite(Number(line.price)) &&
        Number(line.price) >= 0
      );
    });
    if (!complete) {
      setError("Choose or enter a product and variation, then enter a category, unit, valid price and quantity for every row.");
      return;
    }
    const gstPanValue = gstPan.trim().toUpperCase();
    const isGst = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9]Z[A-Z0-9]$/.test(gstPanValue);
    const isPan = /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(gstPanValue);
    if (gstPanValue && !isGst && !isPan) {
      setError("Enter a valid GST or PAN number.");
      return;
    }
    if (!vendor) {
      setError("Select or add a vendor for this purchase.");
      return;
    }

    const warehouse = warehouses.find((item) => item.id === warehouseId);
    if (!warehouse) {
      setError("Select a warehouse for this purchase.");
      return;
    }

    const stagedProducts = [...products];
    const changedProducts = new Map<string, { product: PurchaseProduct; before: PurchaseProduct | null }>();
    const nextCategories = [...categories];
    const items = lines.map((line) => {
      const selectedCategory = line.category === "__new_category" ? line.customCategory.trim() : line.category;
      let product = line.isNewProduct
        ? stagedProducts.find(
            (item) => item.name.toLowerCase() === line.query.trim().toLowerCase() &&
              item.category === selectedCategory,
          )
        : stagedProducts.find((item) => item.id === line.productId);

      if (!product) {
        const category = selectedCategory;
        const highestId = stagedProducts.reduce((highest, item) => {
          const match = item.id.match(/^PRD-(\d+)$/);
          return match ? Math.max(highest, Number(match[1])) : highest;
        }, 0);
        product = {
          id: `PRD-${String(highestId + 1).padStart(4, "0")}`,
          name: line.query.trim(),
          category,
          variations: [],
        };
        stagedProducts.push(product);
        changedProducts.set(product.id, { product, before: null });
        if (!nextCategories.some((item) => item.toLowerCase() === category.toLowerCase())) {
          nextCategories.push(category);
        }
      }

      let savedProduct = product;
      const variationName = line.newVariation || line.isNewProduct
        ? line.variationName.trim()
        : product.variations.find((item) => item.id === line.variationId)?.preset || "";
      let variation = product.variations.find(
        (item) => item.preset.toLowerCase() === variationName.toLowerCase() && item.unit === line.unit,
      );
      if (!variation) {
        variation = {
          id: nextVariationId(stagedProducts.flatMap((item) => item.variations.map((existing) => existing.id))),
          preset: variationName,
          unit: line.unit,
          price: line.price,
        };
        savedProduct = { ...product, variations: [...product.variations, variation] };
        const previous = changedProducts.get(product.id)?.before ?? products.find((item) => item.id === product.id) ?? null;
        changedProducts.set(product.id, { product: savedProduct, before: previous });
        const index = stagedProducts.findIndex((item) => item.id === product!.id);
        stagedProducts[index] = savedProduct;
      }

      const quantity = Number(line.quantity);
      const price = Number(line.price);
      return {
        productId: savedProduct.id,
        productName: savedProduct.name,
        category: savedProduct.category,
        variation: variationName,
        unit: line.unit,
        price,
        quantity,
        total: price * quantity,
      };
    });

    const seenPairs = new Set<string>();
    const duplicate = items.find((item) => {
      const key = `${item.productId}::${item.variation.trim().toLowerCase()}`;
      if (seenPairs.has(key)) return true;
      seenPairs.add(key);
      return false;
    });
    if (duplicate) {
      setError(`${duplicate.productName} (${duplicate.variation}) is already in this purchase. Change its quantity instead of adding it twice.`);
      return;
    }

    const payload = {
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      vendor,
      invoice: invoice.trim(),
      purchasedAt,
      gst: isGst ? gstPanValue : "",
      pan: isPan ? gstPanValue : "",
      paymentMode,
      remark: remark.trim(),
      items,
      total: items.reduce((sum, item) => sum + item.total, 0),
    };
    setSavingPurchase(true);
    try {
      const created = asPurchase(await inventoryRequest<any>(editingPurchaseId ? `/${editingPurchaseId}` : "", {
        method: editingPurchaseId ? "PUT" : "POST",
        body: JSON.stringify(payload),
      }));
      let saved = created;
      if (attachmentFiles.length) {
        try {
          saved = await uploadPurchaseAttachments(created.purchaseId, attachmentFiles);
        } catch (uploadError) {
          window.alert(`Purchase saved, but the attachments failed: ${uploadError instanceof Error ? uploadError.message : "upload error"}. Open the purchase and use Edit to add them again.`);
        }
        setAttachmentFiles([]);
      }
      onSaveProducts([...changedProducts.values()], nextCategories);
      setPurchases((current) => editingPurchaseId
        ? current.map((item) => item.purchaseId === saved.purchaseId ? saved : item)
        : [saved, ...current]);
      setSelectedPurchaseId(saved.purchaseId);
      setEditingPurchaseId(null);
      setError("");
      setView("detail");
      await loadPurchases();
      onStockUpdated();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not save the purchase.");
    } finally {
      setSavingPurchase(false);
    }
  };

  const deletePurchase = async (id: string) => {
    if (!window.confirm("Delete this purchase?")) return;
    try {
      await inventoryRequest(`/${id}`, { method: "DELETE" });
      setSelectedPurchaseId(null);
      setView("list");
      setError("");
      await loadPurchases();
      onStockUpdated();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not delete the purchase.");
    }
  };

  const editingAttachments = uniquePurchaseAttachments(purchases.find((purchase) => purchase.purchaseId === editingPurchaseId)?.attachments ?? []);

  const addAttachmentFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = "";
    setAttachmentFiles((current) => {
      const seen = new Set([
        ...editingAttachments.map((file) => `${file.originalName.toLowerCase()}-${file.size}`),
        ...current.map((file) => `${file.name.toLowerCase()}-${file.size}`),
      ]);
      const unique = picked.filter((file) => {
        const key = `${file.name.toLowerCase()}-${file.size}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return [...current, ...unique].slice(0, 5);
    });
  };

  const canApprove = (["admin", "it", "hr"] as string[]).includes(localStorage.getItem("userRole") || "");

  const approvePurchase = async (purchase: Purchase) => {
    if (purchase.status !== "Pending") return;
    try {
      await inventoryRequest(`/${purchase.purchaseId}/approve`, { method: "POST" });
      setError("");
      await loadPurchases();
      onStockUpdated();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not approve the purchase.");
    }
  };

  const editPurchase = (purchase: Purchase) => {
    setEditingPurchaseId(purchase.purchaseId);
    setSelectedPurchaseId(purchase.purchaseId);
    setWarehouseId(purchase.warehouseId);
    setVendor(purchase.vendor);
    setNewVendor("");
    setInvoice(purchase.invoice);
    setPurchasedAt(purchase.purchasedAt);
    setGstPan(purchase.gst || purchase.pan || "");
    setPaymentMode(purchase.paymentMode || "Cash");
    setRemark(purchase.remark || "");
    setAttachmentFiles([]);
    setLines(purchase.items.map((item) => {
      const product = products.find((entry) => entry.id === item.productId);
      const variation = product?.variations.find((entry) => entry.preset === item.variation && entry.unit === item.unit);
      const categoryExists = categories.includes(item.category);
      return {
        id: `${Date.now()}-${Math.random()}`,
        productId: product?.id || "",
        query: item.productName,
        isNewProduct: !product,
        category: product?.category || (categoryExists ? item.category : "__new_category"),
        customCategory: product ? "" : categoryExists ? "" : item.category,
        variationId: variation?.id || "",
        newVariation: !variation,
        variationName: item.variation,
        unit: item.unit,
        price: String(item.price),
        quantity: String(item.quantity),
      };
    }));
    setError("");
    setView("form");
  };

  const addFirstLine = () => setLines((current) => [...current, createLine()]);
  const filteredPurchases = useMemo(() => {
    const { from, to } = dateRangeKeys(dateRange);
    return purchases.filter((purchase) => {
      const day = localDateKey(purchase.purchasedAt);
      return (!from || day >= from) && (!to || day <= to);
    });
  }, [purchases, dateRange]);
  const purchasePager = usePagination(filteredPurchases);
  const selectedPurchase = purchases.find((item) => item.id === selectedPurchaseId);
  const selectedPurchaseLogs = selectedPurchaseId
    ? purchaseLogs.filter((log) => log.purchaseId === selectedPurchaseId)
    : purchaseLogs;

  const exportAllExcel = () => exportExcel("purchases", [{
    name: "Purchases",
    table: {
      headers: ["Purchase ID", "Invoice", "Purchase date & time", "Recorded on", "Warehouse ID", "Warehouse", "Vendor", "Status", "GST", "PAN", "Payment mode", "Remark", "Bill documents", "Created by", "Approved by", "Rejected by", "Product ID", "Product", "Category", "Variation", "Unit", "Unit price", "Quantity", "Line total", "Purchase total"],
      rows: filteredPurchases.flatMap((purchase) => purchase.items.map((item) => [
        purchase.purchaseId,
        purchase.invoice,
        new Date(purchase.purchasedAt).toLocaleString(),
        purchase.createdAt ? new Date(purchase.createdAt).toLocaleString() : "",
        purchase.warehouseId,
        purchase.warehouseName,
        purchase.vendor,
        purchase.status,
        purchase.gst || "",
        purchase.pan || "",
        purchase.paymentMode || "",
        purchase.remark || "",
        purchase.attachments?.map((attachment) => attachment.originalName).join(", ") || "",
        purchase.createdBy || "",
        purchase.approvedBy || "",
        purchase.rejectedBy || "",
        item.productId,
        item.productName,
        item.category,
        item.variation,
        item.unit,
        item.price,
        item.quantity,
        item.total,
        purchase.total,
      ])),
    },
  }]);

  const exportAllPdf = () => exportPurchaseOrderPdf(filteredPurchases);

  const exportPurchasePdf = (purchase: Purchase) => exportPurchaseOrderPdf(purchase);

  return (
    <section>
      {view === "list" ? (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Stock in</p>
              <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Purchases</h1>
              <p className="mt-1 text-sm text-slate-400">
                Pending purchases do not add stock until they are approved.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {filteredPurchases.length > 0 && (
                <>
                  <Button type="button" variant="outline" onClick={exportAllExcel} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white">
                    <FileSpreadsheet className="mr-2 h-4 w-4" /> Export Excel
                  </Button>
                  <Button type="button" variant="outline" onClick={exportAllPdf} className="border-cyan-900/70 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/70 hover:text-white">
                    <FileText className="mr-2 h-4 w-4" /> Download PDF
                  </Button>
                </>
              )}
              <Button type="button" variant="outline" onClick={() => { setSelectedPurchaseId(null); setView("logs"); }} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white">
                <History className="mr-2 h-4 w-4" /> Log
              </Button>
              <Button onClick={resetForm} className="bg-cyan-500 text-slate-950 hover:bg-cyan-400">
                <Plus className="mr-2 h-4 w-4" /> Add Purchase
              </Button>
            </div>
          </div>

          {error && <p role="alert" className="mb-4 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{error}</p>}
          {loadingPurchases ? (
            <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-10 text-center text-slate-400">Loading purchase orders…</div>
          ) : purchases.length ? (
            <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-full space-y-2 text-sm font-medium text-slate-300 sm:w-72">
                <span>Date range</span>
                <InventoryDateRangePicker value={dateRange} onChange={setDateRange} />
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Purchase ID</th>
                      <th className="px-4 py-3">Invoice</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Warehouse</th>
                      <th className="px-4 py-3">Vendor</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/80">
                    {!filteredPurchases.length && (
                      <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">No purchases in this date range.</td></tr>
                    )}
                    {purchasePager.pageItems.map((purchase) => (
                      <tr key={purchase.purchaseId} onClick={() => { setSelectedPurchaseId(purchase.purchaseId); setView("detail"); }} className="cursor-pointer text-slate-200 hover:bg-slate-800/40">
                        <td className="whitespace-nowrap px-4 py-4 font-mono text-cyan-300">{purchase.purchaseId}</td>
                        <td className="px-4 py-4 font-medium text-white">{purchase.invoice}</td>
                        <td className="whitespace-nowrap px-4 py-4 text-slate-300">
                          {new Date(purchase.purchasedAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-4 text-slate-300">{purchase.warehouseName}</td>
                        <td className="px-4 py-4 text-slate-300">{purchase.vendor}</td>
                        <td className="whitespace-nowrap px-4 py-4 font-semibold text-white">{formatAmount(purchase.total)}</td>
                        <td className="px-4 py-4">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${purchase.status === "Approved" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{purchase.status}</span>
                        </td>
                        <td className="px-4 py-4 text-right" onClick={(event) => event.stopPropagation()}>
                          <div className="flex justify-end gap-1">
                            <Button type="button" variant="outline" size="sm" onClick={() => exportPurchasePdf(purchase)} className="border-cyan-900/70 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/70 hover:text-white" aria-label={`Download PDF for purchase ${purchase.invoice}`}>
                              <FileText className="h-4 w-4" />
                            </Button>
                            {canApprove && purchase.status === "Pending" && <Button type="button" variant="outline" size="sm" onClick={() => approvePurchase(purchase)} className="border-emerald-900/70 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/70 hover:text-white" aria-label={`Approve purchase ${purchase.invoice}`}><Check className="h-4 w-4" /></Button>}
                            <Button type="button" variant="outline" size="sm" onClick={() => editPurchase(purchase)} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white" aria-label={`Edit purchase ${purchase.invoice}`}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button type="button" variant="outline" size="sm" onClick={() => { setSelectedPurchaseId(purchase.purchaseId); setView("logs"); }} className="border-blue-900/70 bg-blue-950/40 text-blue-300 hover:bg-blue-900/70 hover:text-white" aria-label={`View log for purchase ${purchase.invoice}`}>
                              <History className="h-4 w-4" />
                            </Button>
                            <Button type="button" variant="outline" size="sm" onClick={() => deletePurchase(purchase.purchaseId)} className="border-red-900/70 bg-red-950/40 text-red-300 hover:bg-red-900/70 hover:text-white" aria-label={`Delete purchase ${purchase.invoice}`}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePagination pager={purchasePager} />
            </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-700 bg-slate-900/50 px-5 py-12 text-center text-slate-400 sm:py-16">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-600 bg-slate-800 text-cyan-300">
                <ShoppingCart className="h-5 w-5" />
              </div>
              <p className="font-semibold text-slate-200">No purchases yet</p>
              <p className="mx-auto mt-2 max-w-md text-sm">
                Record a vendor purchase and send it for administrator approval.
              </p>
              <Button onClick={resetForm} className="mt-5 bg-blue-600 text-white hover:bg-blue-500">
                <Plus className="mr-2 h-4 w-4" /> Add first purchase
              </Button>
            </div>
          )}
        </>
      ) : view === "detail" && selectedPurchase ? (
        <section>
          {error && <p role="alert" className="mb-4 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{error}</p>}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
            <div className="flex items-center gap-3">
              <Button type="button" variant="ghost" size="icon" onClick={() => setView("list")} className="text-slate-300 hover:bg-slate-800 hover:text-white" aria-label="Back to purchases"><ArrowLeft className="h-5 w-5" /></Button>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Purchase order</p>
                <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">{selectedPurchase.purchaseId}</h1>
                <p className="mt-1 text-sm text-slate-400">Invoice {selectedPurchase.invoice} · {new Date(selectedPurchase.purchasedAt).toLocaleString()}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => exportPurchasePdf(selectedPurchase)} className="border-cyan-900/70 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/70 hover:text-white"><FileText className="mr-2 h-4 w-4" /> PDF</Button>
              <Button type="button" variant="outline" onClick={() => setView("logs")} className="border-blue-900/70 bg-blue-950/40 text-blue-300 hover:bg-blue-900/70 hover:text-white"><History className="mr-2 h-4 w-4" /> Log</Button>
              {canApprove && selectedPurchase.status === "Pending" && <Button type="button" variant="outline" onClick={() => approvePurchase(selectedPurchase)} className="border-emerald-900/70 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/70 hover:text-white"><Check className="mr-2 h-4 w-4" /> Approve</Button>}
              <Button type="button" variant="outline" onClick={() => editPurchase(selectedPurchase)} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"><Pencil className="mr-2 h-4 w-4" /> Edit</Button>
              <Button type="button" variant="outline" onClick={() => deletePurchase(selectedPurchase.id)} className="border-red-900/70 bg-red-950/40 text-red-300 hover:bg-red-900/70 hover:text-white"><Trash2 className="mr-2 h-4 w-4" /> Delete</Button>
            </div>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-5">
              <h2 className="mb-4 font-semibold text-white">Purchase details</h2>
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div><dt className="text-slate-400">Purchase ID</dt><dd className="mt-1 font-medium text-cyan-300">{selectedPurchase.purchaseId}</dd></div>
                <div><dt className="text-slate-400">Invoice</dt><dd className="mt-1 font-medium text-white">{selectedPurchase.invoice}</dd></div>
                <div><dt className="text-slate-400">Status</dt><dd className={`mt-1 ${selectedPurchase.status === "Approved" ? "text-emerald-300" : "text-amber-300"}`}>{selectedPurchase.status}</dd></div>
                <div><dt className="text-slate-400">Vendor</dt><dd className="mt-1 text-white">{selectedPurchase.vendor}</dd></div>
                <div><dt className="text-slate-400">Warehouse</dt><dd className="mt-1 text-white">{selectedPurchase.warehouseName}</dd></div>
                <div><dt className="text-slate-400">GST / PAN</dt><dd className="mt-1 text-white">{selectedPurchase.gst || selectedPurchase.pan || "-"}</dd></div>
                <div><dt className="text-slate-400">Payment mode</dt><dd className="mt-1 text-white">{selectedPurchase.paymentMode || "-"}</dd></div>
                <div className="col-span-2"><dt className="text-slate-400">Remark</dt><dd className="mt-1 whitespace-pre-wrap text-white">{selectedPurchase.remark || "-"}</dd></div>
                <div className="col-span-2"><dt className="text-slate-400">Purchase date &amp; time</dt><dd className="mt-1 text-white">{new Date(selectedPurchase.purchasedAt).toLocaleString()}</dd></div>
                <div className="col-span-2"><dt className="text-slate-400">Recorded on</dt><dd className="mt-1 text-white">{selectedPurchase.createdAt ? new Date(selectedPurchase.createdAt).toLocaleString() : "-"}</dd></div>
              </dl>
            </div>
            <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-5">
              <h2 className="mb-4 font-semibold text-white">Order summary</h2>
              <p className="text-sm text-slate-400">{selectedPurchase.items.length} item{selectedPurchase.items.length === 1 ? "" : "s"}</p>
              <p className="mt-2 text-2xl font-bold text-white">{formatAmount(selectedPurchase.total)}</p>
              <p className="mt-2 text-xs text-slate-400">{selectedPurchase.status === "Pending" ? "Pending approval; stock has not changed." : "Approved; quantities are included in Live Stock."}</p>
            </div>
          </div>
          {selectedPurchase.attachments && selectedPurchase.attachments.length > 0 && (
            <div className="mt-5 rounded-xl border border-slate-700 bg-slate-900/50 p-5">
              <h2 className="mb-4 font-semibold text-white">Bill documents</h2>
              <ul className="space-y-2">
                {uniquePurchaseAttachments(selectedPurchase.attachments).map((file) => (
                  <li key={file.url} className="text-sm">
                    <button type="button" onClick={() => void openPurchaseAttachment(selectedPurchase.purchaseId, file.filename)} className="text-cyan-300 hover:text-white hover:underline">{file.originalName}</button>
                    <span className="ml-2 text-xs text-slate-500">{Math.max(1, Math.round(file.size / 1024))} KB</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-5 overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50">
            <div className="border-b border-slate-700 px-5 py-4"><h2 className="font-semibold text-white">Items</h2></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Variation</th><th className="px-4 py-3">Unit</th><th className="px-4 py-3 text-right">Price</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Total</th></tr></thead>
                <tbody className="divide-y divide-slate-700/80">{selectedPurchase.items.map((item, index) => <tr key={`${item.productId}-${item.variation}-${index}`} className="text-slate-200"><td className="px-4 py-3 font-medium text-white">{item.productName}</td><td className="px-4 py-3">{item.category}</td><td className="px-4 py-3">{item.variation}</td><td className="px-4 py-3">{item.unit}</td><td className="px-4 py-3 text-right">{formatAmount(item.price)}</td><td className="px-4 py-3 text-right">{item.quantity}</td><td className="px-4 py-3 text-right font-semibold">{formatAmount(item.total)}</td></tr>)}</tbody>
                <tfoot className="border-t border-slate-700"><tr><td colSpan={6} className="px-4 py-4 text-right font-semibold text-slate-300">Grand total</td><td className="px-4 py-4 text-right font-bold text-white">{formatAmount(selectedPurchase.total)}</td></tr></tfoot>
              </table>
            </div>
          </div>
        </section>
      ) : view === "logs" ? (
        <section>
          <div className="mb-5 flex items-center gap-3 sm:mb-6">
            <Button type="button" variant="ghost" size="icon" onClick={() => setView(selectedPurchase ? "detail" : "list")} className="text-slate-300 hover:bg-slate-800 hover:text-white" aria-label="Back"><ArrowLeft className="h-5 w-5" /></Button>
            <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Purchase history</p><h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">{selectedPurchase ? `Invoice ${selectedPurchase.invoice} log` : "Purchase log"}</h1></div>
          </div>
          {selectedPurchaseLogs.length ? <div className="space-y-3">{selectedPurchaseLogs.map((log) => <article key={log.id} className="rounded-xl border border-slate-700 bg-slate-900/50 p-4"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold capitalize text-white">{log.action}</p><time className="text-xs text-slate-400">{new Date(log.timestamp).toLocaleString()}</time></div><p className="mt-1 text-sm text-slate-400">By {log.actor}</p><ul className="mt-3 space-y-1 text-sm text-slate-200">{log.summary.map((item, index) => <li key={`${log.id}-${index}`}>{item}</li>)}</ul></article>)}</div> : <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-8 text-center text-slate-400">No activity recorded for this purchase yet.</div>}
        </section>
      ) : (
        <>
          <div className="mb-5 flex items-center gap-3 sm:mb-6">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setView(editingPurchaseId ? "detail" : "list")}
              className="text-slate-300 hover:bg-slate-800 hover:text-white"
              aria-label="Back to purchases"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Stock in</p>
              <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">{editingPurchaseId ? "Edit Purchase" : "Add Purchase"}</h1>
              <p className="mt-1 text-sm text-slate-400">Record items received from a vendor.</p>
            </div>
          </div>

          <form onSubmit={savePurchase} className="space-y-5">
            <section className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-lg backdrop-blur-sm sm:p-6">
              <div className="mb-5 border-b border-slate-700 pb-4">
                <h2 className="font-semibold text-white">Purchase details</h2>
                <p className="mt-1 text-xs text-slate-400">Select the warehouse, vendor and bill information.</p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-2 text-sm font-medium text-slate-300">
                  Store / Warehouse <span className="text-red-300">*</span>
                  <Select value={warehouseId} onValueChange={setWarehouseId}>
                    <SelectTrigger aria-label="Store or warehouse" className={selectClass}>
                      <SelectValue placeholder="Select store/warehouse" />
                    </SelectTrigger>
                    <SelectContent className="border-slate-700 bg-slate-900 text-white">
                      {warehouses.map((warehouse) => (
                        <SelectItem key={warehouse.id} value={warehouse.id} className="focus:bg-slate-800 focus:text-cyan-300">
                          {warehouse.name} · {warehouse.id}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="space-y-2 text-sm font-medium text-slate-300">
                  Vendor name <span className="text-red-300">*</span>
                  <Select value={vendor} onValueChange={setVendor}>
                    <SelectTrigger aria-label="Vendor name" className={selectClass}>
                      <SelectValue placeholder={vendors.length ? "Select vendor" : "No vendors yet — add one below"} />
                    </SelectTrigger>
                    <SelectContent className="border-slate-700 bg-slate-900 text-white">
                      {vendors.map((item) => (
                        <SelectItem key={item} value={item} className="focus:bg-slate-800 focus:text-cyan-300">{item}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <div className="flex gap-2 md:col-start-2 md:-mt-2">
                  <Input
                    value={newVendor}
                    onChange={(event) => setNewVendor(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addVendor();
                      }
                    }}
                    placeholder="Create a new vendor"
                    className={inputClass}
                    aria-label="Create a new vendor"
                  />
                  <Button type="button" variant="outline" onClick={addVendor} className="shrink-0 border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white">
                    <Plus className="mr-1 h-4 w-4" /> Add vendor
                  </Button>
                </div>
                <label className="space-y-2 text-sm font-medium text-slate-300">
                  Bill / invoice number <span className="text-red-300">*</span>
                  <Input value={invoice} onChange={(event) => setInvoice(event.target.value)} placeholder="Enter bill or invoice number" required className={inputClass} />
                </label>
                <label className="space-y-2 text-sm font-medium text-slate-300">
                  Purchase date &amp; time <span className="text-red-300">*</span>
                  <Input type="datetime-local" value={purchasedAt} onChange={(event) => setPurchasedAt(event.target.value)} required className={`${inputClass} [color-scheme:dark]`} />
                  <span className="block text-xs font-normal text-slate-400">Defaults to now; change it if needed.</span>
                </label>
                <label className="space-y-2 text-sm font-medium text-slate-300">
                  GST / PAN number <span className="text-xs font-normal text-slate-500">(optional)</span>
                  <Input value={gstPan} onChange={(event) => setGstPan(event.target.value.toUpperCase())} placeholder="Enter GST or PAN number" maxLength={15} className={inputClass} />
                </label>
                <label className="space-y-2 text-sm font-medium text-slate-300">
                  Payment mode
                  <select value={paymentMode} onChange={(event) => setPaymentMode(event.target.value)} className={nativeSelectClass}>
                    {paymentModes.map((mode) => <option key={mode} value={mode} className="bg-slate-900">{mode}</option>)}
                  </select>
                </label>
              </div>
            </section>

            <section className={`relative rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-lg backdrop-blur-sm sm:p-6 ${openSuggestionLineId ? "z-20" : ""}`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-4">
                <div>
                  <h2 className="font-semibold text-white">Purchase items</h2>
                  <p className="mt-1 text-xs text-slate-400">Search a product and select its variation, unit, price and quantity.</p>
                </div>
                <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">{lines.length} rows</span>
              </div>
              <div>
                <div>
                  <div className="hidden gap-2 px-2 pb-2 text-xs font-medium uppercase tracking-wide text-slate-400 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_2.5rem]">
                    <span>Product</span><span>Category</span><span>Variation</span><span>Unit</span><span>Price</span><span>Qty</span><span>Total</span><span />
                  </div>
                  <div className="space-y-2">
                    {lines.map((line) => {
                      const product = products.find((item) => item.id === line.productId);
                      const suggestions = products.filter((item) =>
                        item.name.toLowerCase().includes(line.query.trim().toLowerCase()),
                      );
                      const rowTotal = (Number(line.price) || 0) * (Number(line.quantity) || 0);
                      return (
                        <div key={line.id} className="grid items-start gap-2 rounded-lg border border-slate-700 bg-slate-950/30 p-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_2.5rem]">
                          <div className="relative">
                            <Input
                              value={line.query}
                              onChange={(event) => setProductQuery(line.id, event.target.value)}
                              onFocus={() => setOpenSuggestionLineId(line.id)}
                              onBlur={() => setOpenSuggestionLineId(null)}
                              placeholder="Search or enter product name"
                              className={inputClass}
                              aria-label="Search product"
                              autoComplete="off"
                            />
                            {openSuggestionLineId === line.id && suggestions.length > 0 && (
                              <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-slate-700 bg-slate-900 p-1 text-white shadow-lg">
                                {suggestions.map((suggestion) => (
                                  <button
                                    key={suggestion.id}
                                    type="button"
                                    onMouseDown={(event) => {
                                      event.preventDefault();
                                      setProductQuery(line.id, suggestion.name);
                                      setOpenSuggestionLineId(null);
                                    }}
                                    className="flex w-full items-center justify-between gap-3 rounded-sm px-2 py-1.5 text-left text-sm text-white hover:bg-slate-800 focus:bg-slate-800 focus:outline-none"
                                  >
                                    <span className="truncate">{suggestion.name}</span>
                                    <span className="shrink-0 text-xs text-slate-400">{suggestion.category}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                          {line.isNewProduct ? (
                            <div className="space-y-1">
                              <Select value={line.category} onValueChange={(value) => updateLine(line.id, value === "__new_category" ? { category: "__new_category", customCategory: "" } : { category: value, customCategory: "" })}>
                                <SelectTrigger aria-label="Product category" className={selectClass}><SelectValue placeholder="Category" /></SelectTrigger>
                                <SelectContent className="border-slate-700 bg-slate-900 text-white">
                                  {categories.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                                  <SelectItem value="__new_category">+ Add new</SelectItem>
                                </SelectContent>
                              </Select>
                              {line.category === "__new_category" && <Input value={line.customCategory} onChange={(event) => updateLine(line.id, { customCategory: event.target.value })} placeholder="New category" className={inputClass} aria-label="New category" />}
                            </div>
                          ) : (
                            <Input readOnly value={product?.category || "—"} className="border-slate-700 bg-slate-900/70 text-slate-300" aria-label="Product category" />
                          )}
                          <div className="space-y-1">
                          {line.newVariation || line.isNewProduct ? (
                            <Input value={line.variationName} onChange={(event) => updateLine(line.id, { variationName: event.target.value })} placeholder="Variation (e.g. 270 gms)" className={inputClass} aria-label="New variation" />
                          ) : (
                            <Select
                              value={line.variationId}
                              onValueChange={(value) => {
                                if (value === "__new_variation") {
                                  updateLine(line.id, { newVariation: true, variationId: "", variationName: "" });
                                  return;
                                }
                                const variation = product?.variations.find((item) => item.id === value);
                                updateLine(line.id, { variationId: value, unit: variation?.unit || line.unit, price: variation?.price || line.price });
                              }}
                              disabled={!product}
                            >
                              <SelectTrigger aria-label="Product variation" className={selectClass}>
                                <SelectValue placeholder={product ? "Add variation" : "Select product"} />
                              </SelectTrigger>
                              <SelectContent className="border-slate-700 bg-slate-900 text-white">
                                {product?.variations.map((variation) => <SelectItem key={variation.id} value={variation.id}>{variation.preset}</SelectItem>)}
                                {product && <SelectItem value="__new_variation">+ Add new variation</SelectItem>}
                              </SelectContent>
                            </Select>
                          )}
                          {line.newVariation && !line.isNewProduct && <Button type="button" variant="ghost" onClick={() => updateLine(line.id, { newVariation: false, variationName: "" })} className="h-7 px-2 text-xs text-slate-400">Choose existing</Button>}
                          </div>
                          <Select value={line.unit} onValueChange={(value) => updateLine(line.id, { unit: value })}>
                            <SelectTrigger aria-label="Unit" className={selectClass}><SelectValue placeholder="Unit" /></SelectTrigger>
                            <SelectContent className="border-slate-700 bg-slate-900 text-white">
                              {units.map((unit) => <SelectItem key={unit} value={unit} className="focus:bg-slate-800 focus:text-cyan-300">{unit}</SelectItem>)}
                            </SelectContent>
                          </Select>
                          <Input type="number" min="0" step="0.01" value={line.price} onChange={(event) => updateLine(line.id, { price: event.target.value })} placeholder="Price" className={inputClass} aria-label="Purchase price" />
                          <Input type="number" min="1" step="1" value={line.quantity} onChange={(event) => updateLine(line.id, { quantity: event.target.value })} aria-label="Quantity" />
                          <div className="flex h-10 items-center justify-end whitespace-nowrap text-sm font-semibold text-white">{formatAmount(rowTotal)}</div>
                          <Button type="button" variant="ghost" size="icon" onClick={() => setLines((current) => current.filter((item) => item.id !== line.id))} className="h-10 w-10 text-slate-400 hover:bg-red-950/50 hover:text-red-300" aria-label="Remove product row">
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-3 border-t border-slate-700 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <Button type="button" variant="outline" onClick={addFirstLine} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white">
                  <Plus className="mr-2 h-4 w-4" /> Add Product
                </Button>
                <p className="text-right text-base font-semibold text-white">Grand total: {formatAmount(lines.reduce((sum, line) => sum + (Number(line.price) || 0) * (Number(line.quantity) || 0), 0))}</p>
              </div>
            </section>

            <section className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-lg backdrop-blur-sm sm:p-6">
              <div className="border-b border-slate-700 pb-4">
                <h2 className="font-semibold text-white">Bill documents</h2>
                <p className="mt-1 text-xs text-slate-400">Optional, PDF or image.</p>
              </div>
              {editingAttachments.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {editingAttachments.map((file) => (
                    <li key={file.url} className="flex items-center justify-between gap-3 text-sm">
                      <button type="button" onClick={() => editingPurchaseId && void openPurchaseAttachment(editingPurchaseId, file.filename)} className="truncate text-left text-cyan-300 hover:text-white hover:underline">{file.originalName}</button>
                      <Button type="button" variant="ghost" size="icon" onClick={() => editingPurchaseId && void removePurchaseAttachment(editingPurchaseId, file.filename)} className="h-8 w-8 shrink-0 text-slate-400 hover:bg-red-950/50 hover:text-red-300" aria-label={`Remove ${file.originalName}`} title="Remove document">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <label className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-600 bg-slate-950/40 px-4 py-6 text-center text-sm text-slate-400 hover:border-cyan-500/60 hover:text-cyan-300">
                <span>Click to choose PDF or image files (up to 5, 10 MB each)</span>
                <input type="file" accept="application/pdf,image/*" multiple onChange={addAttachmentFiles} className="sr-only" />
              </label>
              {attachmentFiles.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {attachmentFiles.map((file, index) => (
                    <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-3 rounded-lg bg-slate-800/60 px-3 py-2 text-sm text-slate-200">
                      <span className="truncate">{file.name}</span>
                      <Button type="button" variant="ghost" size="icon" onClick={() => setAttachmentFiles((current) => current.filter((_, position) => position !== index))} className="text-slate-400 hover:bg-slate-800 hover:text-red-300" aria-label={`Remove ${file.name}`}><X className="h-4 w-4" /></Button>
                    </li>
                  ))}
                </ul>
              )}
              <label className="mt-5 block space-y-2 border-t border-slate-700 pt-5 text-sm font-medium text-slate-300">
                Remark <span className="text-xs font-normal text-slate-500">(optional)</span>
                <textarea value={remark} onChange={(event) => setRemark(event.target.value)} rows={3} maxLength={500} placeholder="Add a note about this purchase" className="w-full resize-y rounded-md border border-slate-600 bg-slate-950/60 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20" />
              </label>
            </section>

            {error && <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{error}</p>}
            <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={() => setView(editingPurchaseId ? "detail" : "list")} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white">Cancel</Button>
              <Button type="submit" disabled={savingPurchase} className="bg-cyan-500 text-slate-950 hover:bg-cyan-400"><Plus className="mr-2 h-4 w-4" /> {savingPurchase ? "Saving…" : editingPurchaseId ? "Save Changes" : "Save Purchase"}</Button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
