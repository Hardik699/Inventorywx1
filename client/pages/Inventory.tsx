import { useEffect, useState } from "react";
import AppNav from "@/components/Navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Boxes,
  PackagePlus,
  Plus,
  ArrowLeft,
  Pencil,
  Trash2,
  Save,
  X,
  History,
} from "lucide-react";

type Variation = {
  id: string;
  preset: string;
  unit: string;
  price: string;
};

type Product = {
  id: string;
  name: string;
  category: string;
  variations: Variation[];
};

type ProductLog = {
  id: string;
  productId: string;
  action: "created" | "updated" | "deleted";
  actor?: string;
  timestamp: string;
  before: Product | null;
  after: Product | null;
};

const productStorageKey = "inventory-products";
const categoryStorageKey = "inventory-categories";
const productLogStorageKey = "inventory-product-logs";
const presets = ["250 gm", "500 gm", "1 kg", "1 can", "1 tin"];
const units = ["pack", "kg", "gm", "can", "tin", "pcs", "bottle", "box"];
const fieldClass =
  "h-10 w-full rounded-md border border-slate-600 bg-slate-950/60 px-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20";

function readStored<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function getLogActor() {
  return localStorage.getItem("currentUser")?.trim() || "Unknown user";
}

function createProductId(products: Product[]) {
  const highestId = products.reduce((highest, product) => {
    const match = product.id.match(/^PRD-(\d+)$/);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `PRD-${String(highestId + 1).padStart(4, "0")}`;
}

function newVariation(
  preset = presets[0],
  unit = "pack",
  price = "",
): Variation {
  return { id: `${Date.now()}-${Math.random()}`, preset, unit, price };
}

export default function Inventory() {
  const [products, setProducts] = useState<Product[]>(() =>
    readStored<Product[]>(productStorageKey, []),
  );
  const [categories, setCategories] = useState<string[]>(() =>
    readStored<string[]>(categoryStorageKey, []),
  );
  const [logs, setLogs] = useState<ProductLog[]>(() =>
    readStored<ProductLog[]>(productLogStorageKey, []),
  );
  const [view, setView] = useState<"products" | "form" | "logs">("products");
  const [logProductId, setLogProductId] = useState<string | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productId, setProductId] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [variationPreset, setVariationPreset] = useState(presets[0]);
  const [variationUnit, setVariationUnit] = useState("pack");
  const [variationPrice, setVariationPrice] = useState("");
  const [variationError, setVariationError] = useState("");
  const [variations, setVariations] = useState<Variation[]>([]);
  const [editingVariationId, setEditingVariationId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    localStorage.setItem(productStorageKey, JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    localStorage.setItem(categoryStorageKey, JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    localStorage.setItem(productLogStorageKey, JSON.stringify(logs));
  }, [logs]);

  const resetForm = () => {
    setEditingProductId(null);
    setProductId(createProductId(products));
    setName("");
    setCategory("");
    setCategoryError("");
    setShowNewCategory(false);
    setNewCategory("");
    setVariations([]);
    setVariationPreset(presets[0]);
    setVariationUnit("pack");
    setVariationPrice("");
    setVariationError("");
    setEditingVariationId(null);
    setView("form");
  };

  const editProduct = (product: Product) => {
    setEditingProductId(product.id);
    setProductId(product.id);
    setName(product.name);
    setCategory(product.category);
    setCategoryError("");
    setShowNewCategory(false);
    setNewCategory("");
    setVariations(product.variations);
    setVariationPreset(presets[0]);
    setVariationUnit("pack");
    setVariationPrice("");
    setVariationError("");
    setEditingVariationId(null);
    setView("form");
  };

  const saveProduct = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!category) {
      setCategoryError("Select or add a category.");
      return;
    }
    const seenVariations = new Set<string>();
    const hasDuplicateVariation = variations.some((variation) => {
      const key = `${variation.preset}:${variation.unit}`;
      if (seenVariations.has(key)) return true;
      seenVariations.add(key);
      return false;
    });
    if (hasDuplicateVariation) {
      setVariationError("This variation and unit have already been added.");
      return;
    }
    if (
      variations.some(
        (variation) =>
          !variation.price || !Number.isFinite(Number(variation.price)) || Number(variation.price) < 0,
      )
    ) {
      setVariationError("Enter a valid price for every variation.");
      return;
    }
    const product: Product = {
      id: productId,
      name: name.trim(),
      category,
      variations,
    };
    const previousProduct = editingProductId
      ? products.find((item) => item.id === editingProductId) || null
      : null;
    setLogs((current) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        productId: product.id,
        action: previousProduct ? "updated" : "created",
        actor: getLogActor(),
        timestamp: new Date().toISOString(),
        before: previousProduct,
        after: product,
      },
      ...current,
    ]);

    setProducts((current) =>
      editingProductId
        ? current.map((item) => (item.id === editingProductId ? product : item))
        : [...current, product],
    );
    setView("products");
  };

  const addCategory = () => {
    const value = newCategory.trim();
    if (!value) return;
    const existing = categories.find(
      (item) => item.toLowerCase() === value.toLowerCase(),
    );
    const selectedCategory = existing || value;
    if (!existing) setCategories((current) => [...current, value]);
    setCategory(selectedCategory);
    setCategoryError("");
    setNewCategory("");
    setShowNewCategory(false);
  };

  const addVariation = () => {
    const price = variationPrice.trim();
    if (!price || !Number.isFinite(Number(price)) || Number(price) < 0) {
      setVariationError("Enter a valid price before adding this variation.");
      return;
    }
    if (
      variations.some(
        (variation) =>
          variation.preset === variationPreset && variation.unit === variationUnit,
      )
    ) {
      setVariationError("This variation and unit have already been added.");
      return;
    }
    setVariations((current) => [
      ...current,
      newVariation(variationPreset, variationUnit, price),
    ]);
    setVariationPreset(presets[0]);
    setVariationUnit("pack");
    setVariationPrice("");
    setVariationError("");
  };

  const updateVariation = (id: string, changes: Partial<Variation>) => {
    setVariations((current) =>
      current.map((variation) =>
        variation.id === id ? { ...variation, ...changes } : variation,
      ),
    );
  };

  const deleteProduct = (id: string) => {
    if (!window.confirm("Delete this product?")) return;
    const deletedProduct = products.find((product) => product.id === id);
    if (deletedProduct) {
      setLogs((current) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          productId: deletedProduct.id,
          action: "deleted",
          actor: getLogActor(),
          timestamp: new Date().toISOString(),
          before: deletedProduct,
          after: null,
        },
        ...current,
      ]);
    }
    setProducts((current) => current.filter((product) => product.id !== id));
  };

  const cancelForm = () => {
    setView("products");
    setEditingVariationId(null);
  };

  const visibleLogs = logProductId
    ? logs.filter((log) => log.productId === logProductId)
    : logs;
  const logProduct = logProductId
    ? products.find((product) => product.id === logProductId)
    : null;

  const getChangedFields = (before: Product, after: Product) => {
    const changedFields = [
      before.name !== after.name ? "Name" : null,
      before.category !== after.category ? "Category" : null,
      JSON.stringify(before.variations.map(({ preset, unit, price }) => ({ preset, unit, price }))) !==
      JSON.stringify(after.variations.map(({ preset, unit, price }) => ({ preset, unit, price })))
        ? "Variations / price"
        : null,
    ].filter((field): field is string => field !== null);
    return changedFields.length ? changedFields.join(", ") : "No product details changed";
  };

  const renderProductSnapshot = (product: Product) => (
    <div className="mt-3 space-y-2 text-sm">
      <p><span className="text-slate-400">Name:</span> <span className="text-white">{product.name}</span></p>
      <p><span className="text-slate-400">Category:</span> <span className="text-white">{product.category}</span></p>
      <div>
        <p className="mb-1 text-slate-400">Variations &amp; price</p>
        {product.variations.length ? (
          <div className="flex flex-wrap gap-2">
            {product.variations.map((variation) => (
              <span key={variation.id} className="rounded-full border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs text-slate-200">
                {variation.preset} / {variation.unit} · Price: {variation.price || "—"}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-slate-500">No variations</p>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-deep-900 via-blue-deep-800 to-slate-900">
      <AppNav />
      <div className="flex min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)]">
        <aside className="w-36 shrink-0 border-r border-slate-700 bg-slate-900/50 backdrop-blur-sm sm:w-60">
          <div className="flex items-center gap-3 border-b border-slate-700 px-3 py-5 sm:px-6 sm:py-6">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-400">
              <Boxes className="h-5 w-5" />
            </div>
            <span className="text-sm font-semibold text-white">Inventory</span>
          </div>
          <nav aria-label="Inventory navigation" className="p-2 sm:p-3">
            <button
              type="button"
              onClick={() => setView("products")}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                view === "products"
                  ? "bg-blue-500/20 text-cyan-300"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Boxes className="h-4 w-4 shrink-0" />
              <span>Product Master</span>
            </button>
          </nav>
        </aside>

        <main
          className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8"
          aria-label="Inventory content"
        >
          <div className="mx-auto w-full max-w-6xl">
            {view === "products" ? (
              <section>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
                  <div>
                    <h1 className="text-2xl font-bold text-white sm:text-3xl">
                      Products
                    </h1>
                    <p className="mt-1 text-sm text-slate-400">
                      Manage your products and variations
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setLogProductId(null);
                        setView("logs");
                      }}
                      className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
                    >
                      <History className="mr-2 h-4 w-4" /> Log
                    </Button>
                    <Button
                      onClick={resetForm}
                      className="bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                    >
                      <Plus className="mr-2 h-4 w-4" /> Add Product
                    </Button>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[620px] text-left text-sm">
                      <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
                        <tr>
                          <th className="px-5 py-4 font-medium">Product ID</th>
                          <th className="px-5 py-4 font-medium">Name</th>
                          <th className="px-5 py-4 font-medium">Category</th>
                          <th className="px-5 py-4 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/80">
                        {products.map((product) => (
                          <tr key={product.id} className="text-slate-200">
                            <td className="whitespace-nowrap px-5 py-4 font-mono text-cyan-300">
                              {product.id}
                            </td>
                            <td className="px-5 py-4 font-medium text-white">
                              {product.name}
                            </td>
                            <td className="px-5 py-4 text-slate-300">
                              {product.category}
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex justify-end gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => editProduct(product)}
                                  className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
                                  aria-label={`Edit ${product.name}`}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setLogProductId(product.id);
                                    setView("logs");
                                  }}
                                  className="border-blue-900/70 bg-blue-950/40 text-blue-300 hover:bg-blue-900/70 hover:text-white"
                                  aria-label={`View logs for ${product.name}`}
                                >
                                  <History className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => deleteProduct(product.id)}
                                  className="border-red-900/70 bg-red-950/40 text-red-300 hover:bg-red-900/70 hover:text-white"
                                  aria-label={`Delete ${product.name}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {products.length === 0 && (
                          <tr>
                            <td
                              colSpan={4}
                              className="px-5 py-16 text-center text-slate-400"
                            >
                              <PackagePlus className="mx-auto mb-3 h-8 w-8 text-slate-500" />
                              <p className="font-medium text-slate-300">
                                No products yet
                              </p>
                              <p className="mt-1 text-sm">
                                Add your first product to get started.
                              </p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            ) : view === "logs" ? (
              <section>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setView("products")}
                      className="text-slate-300 hover:bg-slate-800 hover:text-white"
                      aria-label="Back to products"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div>
                      <h1 className="text-2xl font-bold text-white sm:text-3xl">
                        {logProduct ? `${logProduct.name} Log` : "Product Log"}
                      </h1>
                      <p className="mt-1 text-sm text-slate-400">
                        {logProduct ? `History for ${logProduct.id}` : "Product additions, edits, and deletions"}
                      </p>
                    </div>
                  </div>
                  {logProductId && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setLogProductId(null)}
                      className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
                    >
                      All Product Logs
                    </Button>
                  )}
                </div>
                {visibleLogs.length ? (
                  <div className="space-y-4">
                    {visibleLogs.map((log) => (
                      <article key={log.id} className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-lg backdrop-blur-sm sm:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-700 pb-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${log.action === "created" ? "bg-green-500/15 text-green-300" : log.action === "updated" ? "bg-blue-500/15 text-blue-300" : "bg-red-500/15 text-red-300"}`}>
                              Product {log.action}
                            </span>
                            <span className="font-mono text-sm text-cyan-300">{log.productId}</span>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <time className="text-xs text-slate-400">{new Date(log.timestamp).toLocaleString()}</time>
                            <span className="text-xs text-slate-300">By {log.actor || "Unknown user"}</span>
                          </div>
                        </div>
                        {log.action === "updated" && log.before && log.after ? (
                          <div className="grid gap-4 pt-4 md:grid-cols-2">
                            <div className="rounded-lg border border-slate-700 bg-slate-950/30 p-3 sm:p-4">
                              <p className="mb-3 text-xs text-amber-300">
                                Changed: {getChangedFields(log.before, log.after)}
                              </p>
                              <h2 className="text-sm font-semibold text-slate-300">Before</h2>
                              {renderProductSnapshot(log.before)}
                            </div>
                            <div className="rounded-lg border border-cyan-800/60 bg-cyan-950/20 p-3 sm:p-4">
                              <h2 className="text-sm font-semibold text-cyan-300">After</h2>
                              {renderProductSnapshot(log.after)}
                            </div>
                          </div>
                        ) : (log.after || log.before) ? (
                          <div className="pt-4">
                            <p className="mb-3 text-xs text-amber-300">
                              {log.action === "created" ? "Added product details" : "Removed product details"}
                            </p>
                            {renderProductSnapshot((log.after || log.before)!)}
                          </div>
                        ) : null}
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-700 bg-slate-900/50 px-5 py-16 text-center text-slate-400">
                    <History className="mx-auto mb-3 h-8 w-8 text-slate-500" />
                    <p className="font-medium text-slate-300">
                      {logProductId ? "No activity for this product yet" : "No product activity yet"}
                    </p>
                    <p className="mt-1 text-sm">Product changes will appear here.</p>
                  </div>
                )}
              </section>
            ) : (
              <section className="mx-auto max-w-3xl">
                <div className="mb-5 flex items-center gap-3 sm:mb-6">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={cancelForm}
                    className="text-slate-300 hover:bg-slate-800 hover:text-white"
                    aria-label="Back to products"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                  <div>
                    <h1 className="text-2xl font-bold text-white sm:text-3xl">
                      {editingProductId ? "Edit Product" : "New Product"}
                    </h1>
                    <p className="mt-1 text-sm text-slate-400">
                      Add product details and variations
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={saveProduct}
                  className="space-y-5 rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-xl backdrop-blur-sm sm:space-y-6 sm:p-6"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-2 text-sm font-medium text-slate-300">
                      Product ID
                      <Input
                        value={productId}
                        readOnly
                        className="border-slate-700 bg-slate-950/60 font-mono text-cyan-300"
                      />
                    </label>
                    <label className="space-y-2 text-sm font-medium text-slate-300">
                      Product Name
                      <Input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Enter product name"
                        required
                        className="border-slate-600 bg-slate-950/60 text-white placeholder:text-slate-500"
                      />
                    </label>
                    <label className="space-y-2 text-sm font-medium text-slate-300 sm:col-span-2">
                      Category
                      <Select
                        value={showNewCategory ? "__add_new__" : category}
                        onValueChange={(value) => {
                          if (value === "__add_new__") {
                            setShowNewCategory(true);
                            setCategory("");
                            setCategoryError("");
                          } else {
                            setShowNewCategory(false);
                            setCategory(value);
                            setCategoryError("");
                          }
                        }}
                      >
                        <SelectTrigger
                          aria-label="Category"
                          className="h-10 w-full border-slate-600 bg-slate-950/60 text-white focus:ring-cyan-500/20"
                        >
                          <SelectValue placeholder="Select a category" />
                        </SelectTrigger>
                        <SelectContent className="border-slate-700 bg-slate-900 text-white">
                          {categories.map((item) => (
                            <SelectItem
                              key={item}
                              value={item}
                              className="focus:bg-slate-800 focus:text-cyan-300"
                            >
                              {item}
                            </SelectItem>
                          ))}
                          <SelectItem
                            value="__add_new__"
                            className="focus:bg-slate-800 focus:text-cyan-300"
                          >
                            + Add New Category
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      {categoryError && (
                        <p role="alert" className="mt-1 text-sm text-red-300">
                          {categoryError}
                        </p>
                      )}
                    </label>
                    {showNewCategory && (
                      <div className="flex gap-2 sm:col-span-2">
                        <Input
                          value={newCategory}
                          onChange={(event) => setNewCategory(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              addCategory();
                            }
                          }}
                          placeholder="Enter category name"
                          autoFocus
                          className="border-slate-600 bg-slate-950/60 text-white placeholder:text-slate-500"
                        />
                        <Button
                          type="button"
                          onClick={addCategory}
                          className="shrink-0 bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                        >
                          Add
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-700 pt-5 sm:pt-6">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-semibold text-white">Variations</h2>
                        <p className="mt-1 text-xs text-slate-400">
                          Add one or more sizes or package types
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
                        {variations.length} added
                      </span>
                    </div>

                    <div className="grid gap-3 rounded-lg border border-slate-700 bg-slate-950/30 p-3 sm:grid-cols-2 sm:items-end sm:p-4 lg:grid-cols-[1fr_1fr_1fr_auto]">
                      <label className="space-y-2 text-sm font-medium text-slate-300">
                        Variation
                        <select
                          value={variationPreset}
                          onChange={(event) => setVariationPreset(event.target.value)}
                          className={fieldClass}
                        >
                          {presets.map((preset) => (
                            <option key={preset} value={preset}>
                              {preset}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-2 text-sm font-medium text-slate-300">
                        Unit
                        <select
                          value={variationUnit}
                          onChange={(event) => setVariationUnit(event.target.value)}
                          className={fieldClass}
                        >
                          {units.map((unit) => (
                            <option key={unit} value={unit}>
                              {unit}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-2 text-sm font-medium text-slate-300">
                        Price
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={variationPrice}
                          onChange={(event) => setVariationPrice(event.target.value)}
                          placeholder="Enter price"
                          className="border-slate-600 bg-slate-950/60 text-white placeholder:text-slate-500"
                        />
                      </label>
                      <Button
                        type="button"
                        onClick={addVariation}
                        className="bg-blue-600 text-white hover:bg-blue-500"
                      >
                        <Plus className="mr-2 h-4 w-4" /> Add Variation
                      </Button>
                    </div>
                    {variationError && (
                      <p role="alert" className="mt-2 text-sm text-red-300">
                        {variationError}
                      </p>
                    )}

                    {variations.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {variations.map((variation) => (
                          <div
                            key={variation.id}
                            className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/60 p-3"
                          >
                            {editingVariationId === variation.id ? (
                              <>
                                <select
                                  value={variation.preset}
                                  onChange={(event) =>
                                    updateVariation(variation.id, {
                                      preset: event.target.value,
                                    })
                                  }
                                  className={`${fieldClass} min-w-32 flex-1`}
                                  aria-label="Edit variation size"
                                >
                                  {presets.map((preset) => (
                                    <option key={preset} value={preset}>
                                      {preset}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={variation.unit}
                                  onChange={(event) =>
                                    updateVariation(variation.id, {
                                      unit: event.target.value,
                                    })
                                  }
                                  className={`${fieldClass} min-w-28 flex-1`}
                                  aria-label="Edit variation unit"
                                >
                                  {units.map((unit) => (
                                    <option key={unit} value={unit}>
                                      {unit}
                                    </option>
                                  ))}
                                </select>
                                <Input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={variation.price || ""}
                                  onChange={(event) =>
                                    updateVariation(variation.id, {
                                      price: event.target.value,
                                    })
                                  }
                                  placeholder="Price"
                                  className="h-10 min-w-28 flex-1 border-slate-600 bg-slate-950/60 text-white placeholder:text-slate-500"
                                  aria-label="Edit variation price"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => {
                                    const duplicate = variations.some(
                                      (item) =>
                                        item.id !== variation.id &&
                                        item.preset === variation.preset &&
                                        item.unit === variation.unit,
                                    );
                                    if (duplicate) {
                                      setVariationError("This variation and unit have already been added.");
                                      return;
                                    }
                                    if (
                                      !variation.price ||
                                      !Number.isFinite(Number(variation.price)) ||
                                      Number(variation.price) < 0
                                    ) {
                                      setVariationError("Enter a valid price for this variation.");
                                      return;
                                    }
                                    setVariationError("");
                                    setEditingVariationId(null);
                                  }}
                                  className="bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                                >
                                  <Save className="mr-1.5 h-4 w-4" /> Save
                                </Button>
                              </>
                            ) : (
                              <>
                                <span className="min-w-0 flex-1 text-sm font-medium text-slate-200">
                                  {variation.preset} <span className="text-slate-500">/</span>{" "}
                                  {variation.unit} <span className="text-slate-500">·</span>{" "}
                                  {variation.price ? `Price: ${variation.price}` : "Price not set"}
                                </span>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setEditingVariationId(variation.id)}
                                  className="border-slate-600 bg-slate-900 text-slate-200 hover:bg-slate-700 hover:text-white"
                                  aria-label={`Edit ${variation.preset} variation`}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setVariations((current) =>
                                      current.filter((item) => item.id !== variation.id),
                                    );
                                    setVariationError("");
                                    if (editingVariationId === variation.id) {
                                      setEditingVariationId(null);
                                    }
                                  }}
                                  className="border-red-900/70 bg-red-950/40 text-red-300 hover:bg-red-900/70 hover:text-white"
                                  aria-label={`Remove ${variation.preset} variation`}
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-700 pt-4 sm:flex-row sm:pt-5">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={cancelForm}
                      className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      className="bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                    >
                      <Save className="mr-2 h-4 w-4" />
                      {editingProductId ? "Save Changes" : "Save Product"}
                    </Button>
                  </div>
                </form>
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
