import { useEffect, useState } from "react";
import { ArrowLeft, Plus, ShoppingCart, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  variationId: string;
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
  warehouseId: string;
  warehouseName: string;
  vendor: string;
  invoice: string;
  purchasedAt: string;
  items: SavedPurchaseLine[];
  total: number;
  status: "Pending";
};

const purchaseStorageKey = "inventory-purchases";
const vendorStorageKey = "inventory-vendors";
const inputClass =
  "border-slate-600 bg-slate-950/60 text-white placeholder:text-slate-500";
const selectClass =
  "h-10 w-full border-slate-600 bg-slate-950/60 text-white focus:ring-cyan-500/20";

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
    variationId: "",
    unit: "",
    price: "",
    quantity: "1",
  };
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
  units: string[];
};

export default function InventoryPurchases({
  products,
  warehouses,
  units,
}: Props) {
  const [purchases, setPurchases] = useState<Purchase[]>(() =>
    readStored<Purchase[]>(purchaseStorageKey, []),
  );
  const [vendors, setVendors] = useState<string[]>(() =>
    readStored<string[]>(vendorStorageKey, []),
  );
  const [view, setView] = useState<"list" | "form">("list");
  const [warehouseId, setWarehouseId] = useState("");
  const [vendor, setVendor] = useState("");
  const [newVendor, setNewVendor] = useState("");
  const [invoice, setInvoice] = useState("");
  const [purchasedAt, setPurchasedAt] = useState(localDateTime);
  const [lines, setLines] = useState<PurchaseLine[]>([createLine()]);
  const [error, setError] = useState("");

  useEffect(() => {
    localStorage.setItem(purchaseStorageKey, JSON.stringify(purchases));
  }, [purchases]);

  useEffect(() => {
    localStorage.setItem(vendorStorageKey, JSON.stringify(vendors));
  }, [vendors]);

  const resetForm = () => {
    setWarehouseId("");
    setVendor("");
    setNewVendor("");
    setInvoice("");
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

  const addVendor = () => {
    const value = newVendor.trim();
    if (!value) return;
    if (vendors.some((existing) => existing.toLowerCase() === value.toLowerCase())) {
      setError("This vendor already exists.");
      return;
    }
    setVendors((current) => [...current, value]);
    setVendor(value);
    setNewVendor("");
    setError("");
  };

  const savePurchase = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const complete = lines.length > 0 && lines.every(
      (line) =>
        line.productId &&
        line.variationId &&
        line.unit &&
        Number(line.quantity) > 0 &&
        Number.isFinite(Number(line.price)) &&
        Number(line.price) >= 0,
    );
    if (!complete) {
      setError("Choose a product and variation, then enter a valid price and quantity for every row.");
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

    const items = lines.map((line) => {
      const product = products.find((item) => item.id === line.productId)!;
      const variation = product.variations.find(
        (item) => item.id === line.variationId,
      )!;
      const quantity = Number(line.quantity);
      const price = Number(line.price);
      return {
        productId: product.id,
        productName: product.name,
        category: product.category,
        variation: variation.preset,
        unit: line.unit,
        price,
        quantity,
        total: price * quantity,
      };
    });

    const purchase: Purchase = {
      id: `${Date.now()}-${Math.random()}`,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      vendor,
      invoice: invoice.trim(),
      purchasedAt,
      items,
      total: items.reduce((sum, item) => sum + item.total, 0),
      status: "Pending",
    };
    setPurchases((current) => [purchase, ...current]);
    setError("");
    setView("list");
  };

  const deletePurchase = (id: string) => {
    if (!window.confirm("Delete this purchase?")) return;
    setPurchases((current) => current.filter((purchase) => purchase.id !== id));
  };

  const addFirstLine = () => setLines((current) => [...current, createLine()]);

  return (
    <section>
      {view === "list" ? (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Stock in</p>
              <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Purchases</h1>
              <p className="mt-1 text-sm text-slate-400">
                Purchases are saved as pending for administrator review and do not change stock yet.
              </p>
            </div>
            <Button onClick={resetForm} className="bg-cyan-500 text-slate-950 hover:bg-cyan-400">
              <Plus className="mr-2 h-4 w-4" /> Add Purchase
            </Button>
          </div>

          {purchases.length ? (
            <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Invoice</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Warehouse</th>
                      <th className="px-4 py-3">Vendor</th>
                      <th className="px-4 py-3">Items</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/80">
                    {purchases.map((purchase) => (
                      <tr key={purchase.id} className="text-slate-200">
                        <td className="px-4 py-4 font-medium text-white">{purchase.invoice}</td>
                        <td className="whitespace-nowrap px-4 py-4 text-slate-300">
                          {new Date(purchase.purchasedAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-4 text-slate-300">{purchase.warehouseName}</td>
                        <td className="px-4 py-4 text-slate-300">{purchase.vendor}</td>
                        <td className="px-4 py-4 text-slate-300">
                          {purchase.items.map((item) => `${item.productName} (${item.quantity})`).join(", ")}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 font-semibold text-white">{formatAmount(purchase.total)}</td>
                        <td className="px-4 py-4">
                          <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300">{purchase.status}</span>
                        </td>
                        <td className="px-4 py-4 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => deletePurchase(purchase.id)}
                            className="border-red-900/70 bg-red-950/40 text-red-300 hover:bg-red-900/70 hover:text-white"
                            aria-label={`Delete purchase ${purchase.invoice}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
      ) : (
        <>
          <div className="mb-5 flex items-center gap-3 sm:mb-6">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setView("list")}
              className="text-slate-300 hover:bg-slate-800 hover:text-white"
              aria-label="Back to purchases"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Stock in</p>
              <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">Add Purchase</h1>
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
                  <Input type="datetime-local" value={purchasedAt} onChange={(event) => setPurchasedAt(event.target.value)} required className={inputClass} />
                  <span className="block text-xs font-normal text-slate-400">Defaults to now; change it if needed.</span>
                </label>
              </div>
            </section>

            <section className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-lg backdrop-blur-sm sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-4">
                <div>
                  <h2 className="font-semibold text-white">Purchase items</h2>
                  <p className="mt-1 text-xs text-slate-400">Search a product and select its variation, unit, price and quantity.</p>
                </div>
                <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">{lines.length} rows</span>
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[1120px]">
                  <div className="grid grid-cols-[2fr_1fr_1.3fr_0.8fr_0.9fr_0.8fr_0.9fr_2.5rem] gap-2 px-2 pb-2 text-xs font-medium uppercase tracking-wide text-slate-400">
                    <span>Product</span><span>Category</span><span>Variation</span><span>Unit</span><span>Price</span><span>Qty</span><span>Total</span><span />
                  </div>
                  <div className="space-y-2">
                    {lines.map((line) => {
                      const product = products.find((item) => item.id === line.productId);
                      const selectedVariation = product?.variations.find((item) => item.id === line.variationId);
                      const suggestions = products.filter((item) =>
                        item.name.toLowerCase().includes(line.query.trim().toLowerCase()),
                      ).slice(0, 8);
                      const rowTotal = (Number(line.price) || 0) * (Number(line.quantity) || 0);
                      return (
                        <div key={line.id} className="grid grid-cols-[2fr_1fr_1.3fr_0.8fr_0.9fr_0.8fr_0.9fr_2.5rem] items-start gap-2 rounded-lg border border-slate-700 bg-slate-950/30 p-2">
                          <div className="relative">
                            <Input
                              value={line.query}
                              onChange={(event) => {
                                updateLine(line.id, { query: event.target.value, productId: "", variationId: "", unit: "", price: "" });
                              }}
                              placeholder="Search product name"
                              className={inputClass}
                              aria-label="Search product"
                              autoComplete="off"
                            />
                            {line.query && !product && suggestions.length > 0 && (
                              <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-auto rounded-lg border border-slate-600 bg-slate-900 p-1 shadow-xl">
                                {suggestions.map((suggestion) => (
                                  <button
                                    key={suggestion.id}
                                    type="button"
                                    onClick={() => {
                                      const firstVariation = suggestion.variations[0];
                                      updateLine(line.id, {
                                        productId: suggestion.id,
                                        query: suggestion.name,
                                        variationId: firstVariation?.id || "",
                                        unit: firstVariation?.unit || units[0] || "",
                                        price: firstVariation?.price || "",
                                      });
                                    }}
                                    className="flex w-full flex-col rounded-md px-3 py-2 text-left hover:bg-slate-800"
                                  >
                                    <span className="text-sm text-white">{suggestion.name}</span>
                                    <span className="text-xs text-slate-400">{suggestion.category} · {suggestion.id}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                            {line.query && !product && suggestions.length === 0 && (
                              <p className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-400">No matching products found.</p>
                            )}
                          </div>
                          <Input readOnly value={product?.category || "—"} className="border-slate-700 bg-slate-900/70 text-slate-300" aria-label="Product category" />
                          <Select
                            value={line.variationId}
                            onValueChange={(value) => {
                              const variation = product?.variations.find((item) => item.id === value);
                              updateLine(line.id, {
                                variationId: value,
                                unit: variation?.unit || line.unit,
                                price: variation?.price || line.price,
                              });
                            }}
                            disabled={!product || product.variations.length === 0}
                          >
                            <SelectTrigger aria-label="Product variation" className={selectClass}>
                              <SelectValue placeholder={product ? "No variations" : "Select product"} />
                            </SelectTrigger>
                            <SelectContent className="border-slate-700 bg-slate-900 text-white">
                              {product?.variations.map((variation) => (
                                <SelectItem key={variation.id} value={variation.id} className="focus:bg-slate-800 focus:text-cyan-300">
                                  {variation.preset}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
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

            {error && <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{error}</p>}
            <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={() => setView("list")} className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white">Cancel</Button>
              <Button type="submit" className="bg-cyan-500 text-slate-950 hover:bg-cyan-400"><Plus className="mr-2 h-4 w-4" /> Save Purchase</Button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
