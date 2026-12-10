import { useEffect, useRef, useState } from "react";
import AppNav from "@/components/Navigation";
import InventoryPurchases from "@/pages/InventoryPurchases";
import InventoryOverview from "@/pages/InventoryOverview";
import InventoryLiveStock from "@/pages/InventoryLiveStock";
import InventoryClosingStock from "@/pages/InventoryClosingStock";
import InventoryStockTransfer from "@/pages/InventoryStockTransfer";
import InventoryWelcomePopup from "@/components/inventory-welcome-popup";
import InventoryVariationReport from "@/pages/InventoryVariationReport";
import InventoryNotifications from "@/pages/InventoryNotifications";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";
import { nextVariationId } from "@/lib/inventory-variation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TablePagination, usePagination } from "@/components/inventory-pagination";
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
  Tags,
  Scale,
  Ruler,
  Settings2,
  Building2,
  MapPin,
  ShoppingCart,
  Activity,
  ClipboardList,
  ArrowLeftRight,
  Truck,
  LayoutDashboard,
  Bell,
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

type Warehouse = {
  id: string;
  name: string;
  address: string;
};

type StockBalance = {
  productId: string;
  productName: string;
  category: string;
  warehouseId: string;
  warehouseName: string;
  variation: string;
  unit: string;
  quantity: number;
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

type CatalogData = {
  products: Product[];
  warehouses: Warehouse[];
  categories: string[];
  vendors: string[];
  variationOptions: string[];
  unitOptions: string[];
};

type OptionType = "categories" | "variations" | "units" | "vendors";

const productStorageKey = "inventory-products";
const warehouseStorageKey = "inventory-warehouses";
const categoryStorageKey = "inventory-categories";
const vendorStorageKey = "inventory-vendors";
const productLogStorageKey = "inventory-product-logs";
const defaultVariations = ["250 gm", "500 gm", "1 kg", "1 can", "1 tin"];
const defaultUnits = ["pack", "kg", "gm", "can", "tin", "pcs", "bottle", "box"];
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

function createWarehouseId(warehouses: Warehouse[]) {
  const year = new Date().getFullYear();
  const prefix = `WH-${year}-`;
  const highestId = warehouses.reduce((highest, warehouse) => {
    const match = warehouse.id.startsWith(prefix)
      ? warehouse.id.slice(prefix.length).match(/^(\d+)$/)
      : null;
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `${prefix}${String(highestId + 1).padStart(4, "0")}`;
}

function createProductId(products: Product[]) {
  const highestId = products.reduce((highest, product) => {
    const match = product.id.match(/^PRD-(\d+)$/);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `PRD-${String(highestId + 1).padStart(4, "0")}`;
}

function newVariation(
  id: string,
  preset = defaultVariations[0],
  unit = defaultUnits[0],
  price = "",
): Variation {
  return { id, preset, unit, price };
}

export default function Inventory() {
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [stockBalances, setStockBalances] = useState<StockBalance[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [productCategoryFilter, setProductCategoryFilter] = useState("all");
  const visibleProducts = productCategoryFilter === "all"
    ? products
    : products.filter((product) => product.category === productCategoryFilter);
  const productPager = usePagination(visibleProducts);
  const warehousePager = usePagination(warehouses);
  const [variationOptions, setVariationOptions] = useState<string[]>(defaultVariations);
  const [unitOptions, setUnitOptions] = useState<string[]>(defaultUnits);
  const [vendors, setVendors] = useState<string[]>([]);
  const [optionInputs, setOptionInputs] = useState<Record<OptionType, string>>({
    categories: "",
    variations: "",
    units: "",
    vendors: "",
  });
  const [optionEditor, setOptionEditor] = useState<{
    type: OptionType;
    value: string;
    text: string;
  } | null>(null);
  const [optionError, setOptionError] = useState("");
  const [logs, setLogs] = useState<ProductLog[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const persistedLogIds = useRef<Set<string>>(new Set());
  const [view, setView] = useState<
    | "overview"
    | "products"
    | "live-stock"
    | "form"
    | "logs"
    | "options"
    | "warehouses"
    | "warehouse-form"
    | "purchases"
    | "closing-stock"
    | "stock-transfer"
    | "variation-report"
    | "notifications"
  >(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("section") === "purchases" ? "purchases" : "overview");
  const [editingWarehouseId, setEditingWarehouseId] = useState<string | null>(null);
  const [warehouseId, setWarehouseId] = useState("");
  const [warehouseName, setWarehouseName] = useState("");
  const [warehouseAddress, setWarehouseAddress] = useState("");
  const [warehouseError, setWarehouseError] = useState("");
  const [logProductId, setLogProductId] = useState<string | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productId, setProductId] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [variationPreset, setVariationPreset] = useState(defaultVariations[0]);
  const [variationUnit, setVariationUnit] = useState(defaultUnits[0]);
  const [variationPrice, setVariationPrice] = useState("");
  const [variationError, setVariationError] = useState("");
  const [variations, setVariations] = useState<Variation[]>([]);
  const [editingVariationId, setEditingVariationId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    const loadCatalog = async () => {
      try {
        const [catalogResponse, logsResponse] = await Promise.all([
          inventoryFetch("/api/inventory/catalog"),
          inventoryFetch("/api/inventory/catalog/logs"),
        ]);
        if (redirectIfInventorySessionMissing(catalogResponse) || redirectIfInventorySessionMissing(logsResponse)) return;
        const catalogResult = await catalogResponse.json();
        const logsResult = await logsResponse.json();
        if (!catalogResponse.ok || !catalogResult.success || !logsResponse.ok || !logsResult.success) {
          throw new Error(catalogResult.error || logsResult.error || "Could not load inventory data.");
        }
        if (cancelled) return;

        const saved = catalogResult.data as CatalogData;
        const savedLogs = logsResult.data as ProductLog[];
        const isEmpty = !saved.products.length && !saved.warehouses.length && !saved.categories.length && !savedLogs.length;
        persistedLogIds.current = new Set(savedLogs.map((log) => log.id));
        setProducts(isEmpty ? readStored<Product[]>(productStorageKey, []) : saved.products);
        setWarehouses(isEmpty ? readStored<Warehouse[]>(warehouseStorageKey, []) : saved.warehouses);
        setCategories(isEmpty ? readStored<string[]>(categoryStorageKey, []) : saved.categories);
        setVariationOptions(saved.variationOptions);
        setUnitOptions(saved.unitOptions);
        setVendors(saved.vendors.length ? saved.vendors : readStored<string[]>(vendorStorageKey, []));
        setLogs(isEmpty ? readStored<ProductLog[]>(productLogStorageKey, []) : savedLogs);
        setCatalogLoaded(true);
      } catch (error) {
        console.error(error);
      }
    };
    void loadCatalog();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!catalogLoaded) return;
    void inventoryFetch("/api/inventory/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ products, warehouses, categories, vendors, variationOptions, unitOptions }),
    }).then(redirectIfInventorySessionMissing);
  }, [catalogLoaded, products, warehouses, categories, vendors, variationOptions, unitOptions]);

  useEffect(() => {
    if (!catalogLoaded) return;
    const unsaved = logs.filter((log) => !persistedLogIds.current.has(log.id));
    if (!unsaved.length) return;
    unsaved.forEach((log) => persistedLogIds.current.add(log.id));
    void inventoryFetch("/api/inventory/catalog/logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ logs: unsaved }),
    });
  }, [catalogLoaded, logs]);

  const refreshStock = async () => {
    try {
      const response = await inventoryFetch("/api/inventory/purchases/stock");
      if (redirectIfInventorySessionMissing(response)) return;
      const result = await response.json();
      if (response.ok && result.success) setStockBalances(result.data);
    } catch {
      setStockBalances([]);
    }
  };

  useEffect(() => { void refreshStock(); }, []);

  const resetForm = () => {
    setEditingProductId(null);
    setProductId(createProductId(products));
    setName("");
    setCategory("");
    setCategoryError("");
    setShowNewCategory(false);
    setNewCategory("");
    setVariations([]);
    setVariationPreset(variationOptions[0] || "");
    setVariationUnit(unitOptions[0] || "");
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
    setVariationPreset(variationOptions[0] || "");
    setVariationUnit(unitOptions[0] || "");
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

  const openNewWarehouseForm = () => {
    setEditingWarehouseId(null);
    setWarehouseId(createWarehouseId(warehouses));
    setWarehouseName("");
    setWarehouseAddress("");
    setWarehouseError("");
    setView("warehouse-form");
  };

  const editWarehouse = (warehouse: Warehouse) => {
    setEditingWarehouseId(warehouse.id);
    setWarehouseId(warehouse.id);
    setWarehouseName(warehouse.name);
    setWarehouseAddress(warehouse.address);
    setWarehouseError("");
    setView("warehouse-form");
  };

  const saveWarehouse = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const id = warehouseId.trim();
    if (!id || !warehouseName.trim() || !warehouseAddress.trim()) {
      setWarehouseError("Enter the warehouse name, ID, and address.");
      return;
    }
    if (
      warehouses.some(
        (warehouse) =>
          warehouse.id.toLowerCase() === id.toLowerCase() &&
          warehouse.id !== editingWarehouseId,
      )
    ) {
      setWarehouseError("This warehouse ID is already in use.");
      return;
    }
    const warehouse = {
      id,
      name: warehouseName.trim(),
      address: warehouseAddress.trim(),
    };
    setWarehouses((current) =>
      editingWarehouseId
        ? current.map((item) => item.id === editingWarehouseId ? warehouse : item)
        : [...current, warehouse],
    );
    setView("warehouses");
  };

  const deleteWarehouse = (id: string) => {
    if (!window.confirm("Delete this warehouse?")) return;
    setWarehouses((current) => current.filter((warehouse) => warehouse.id !== id));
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

  const getOptionValues = (type: OptionType) =>
    type === "categories"
      ? categories
      : type === "variations"
        ? variationOptions
        : type === "units"
          ? unitOptions
          : vendors;

  const setOptionValues = (type: OptionType, values: string[]) => {
    if (type === "categories") setCategories(values);
    else if (type === "variations") setVariationOptions(values);
    else if (type === "units") setUnitOptions(values);
    else setVendors(values);
  };

  const addManagedOption = (type: OptionType) => {
    const value = optionInputs[type].trim();
    if (!value) return;
    if (getOptionValues(type).some((item) => item.toLowerCase() === value.toLowerCase())) {
      setOptionError(`“${value}” already exists.`);
      return;
    }
    setOptionValues(type, [...getOptionValues(type), value]);
    setOptionInputs((current) => ({ ...current, [type]: "" }));
    setOptionError("");
  };

  const saveOptionEdit = () => {
    if (!optionEditor) return;
    const nextValue = optionEditor.text.trim();
    if (!nextValue) return;
    if (
      getOptionValues(optionEditor.type).some(
        (item) =>
          item !== optionEditor.value &&
          item.toLowerCase() === nextValue.toLowerCase(),
      )
    ) {
      setOptionError(`“${nextValue}” already exists.`);
      return;
    }
    if (
      optionEditor.type !== "categories" &&
      products.some((product) => {
        const seen = new Set<string>();
        return product.variations.some((variation) => {
          const preset =
            optionEditor.type === "variations" && variation.preset === optionEditor.value
              ? nextValue
              : variation.preset;
          const unit =
            optionEditor.type === "units" && variation.unit === optionEditor.value
              ? nextValue
              : variation.unit;
          const key = `${preset}:${unit}`;
          if (seen.has(key)) return true;
          seen.add(key);
          return false;
        });
      })
    ) {
      setOptionError("This rename would create duplicate variations in a product.");
      return;
    }

    setOptionValues(
      optionEditor.type,
      getOptionValues(optionEditor.type).map((item) =>
        item === optionEditor.value ? nextValue : item,
      ),
    );

    if (optionEditor.type === "categories" && category === optionEditor.value) {
      setCategory(nextValue);
    }
    if (optionEditor.type === "variations" && variationPreset === optionEditor.value) {
      setVariationPreset(nextValue);
    }
    if (optionEditor.type === "units" && variationUnit === optionEditor.value) {
      setVariationUnit(nextValue);
    }

    const updatedProducts = products
      .map((before) => {
        let after = before;
        if (optionEditor.type === "categories" && before.category === optionEditor.value) {
          after = { ...before, category: nextValue };
        } else if (optionEditor.type === "variations") {
          after = {
            ...before,
            variations: before.variations.map((variation) =>
              variation.preset === optionEditor.value
                ? { ...variation, preset: nextValue }
                : variation,
            ),
          };
        } else if (optionEditor.type === "units") {
          after = {
            ...before,
            variations: before.variations.map((variation) =>
              variation.unit === optionEditor.value
                ? { ...variation, unit: nextValue }
                : variation,
            ),
          };
        }
        return JSON.stringify(before) === JSON.stringify(after)
          ? null
          : { before, after };
      })
      .filter((entry): entry is { before: Product; after: Product } => entry !== null);

    if (updatedProducts.length) {
      setProducts((current) =>
        current.map(
          (product) =>
            updatedProducts.find((entry) => entry.before.id === product.id)?.after || product,
        ),
      );
      setLogs((current) => [
        ...updatedProducts.map(({ before, after }) => ({
          id: `${Date.now()}-${Math.random()}`,
          productId: after.id,
          action: "updated" as const,
          actor: getLogActor(),
          timestamp: new Date().toISOString(),
          before,
          after,
        })),
        ...current,
      ]);
    }

    setOptionEditor(null);
    setOptionError("");
  };

  const deleteManagedOption = (type: OptionType, value: string) => {
    const isInUse = type !== "vendors" && products.some((product) =>
      type === "categories"
        ? product.category === value
        : product.variations.some((variation) =>
            type === "variations"
              ? variation.preset === value
              : variation.unit === value,
          ),
    );
    if (isInUse) {
      setOptionError(`“${value}” is used by a saved product. Rename it or update that product first.`);
      return;
    }
    setOptionValues(
      type,
      getOptionValues(type).filter((item) => item !== value),
    );
    if (type === "categories" && category === value) setCategory("");
    if (type === "variations" && variationPreset === value) {
      setVariationPreset(variationOptions.find((item) => item !== value) || "");
    }
    if (type === "units" && variationUnit === value) {
      setVariationUnit(unitOptions.find((item) => item !== value) || "");
    }
    setOptionError("");
  };

  const addVariation = () => {
    if (!variationOptions.length || !unitOptions.length) {
      setVariationError("Add at least one variation and one unit in Manage Options first.");
      return;
    }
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
      newVariation(
        nextVariationId([
          ...products.flatMap((product) => product.variations.map((item) => item.id)),
          ...variations.map((item) => item.id),
        ]),
        variationPreset,
        variationUnit,
        price,
      ),
    ]);
    setVariationPreset(variationOptions[0] || "");
    setVariationUnit(unitOptions[0] || "");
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

  const optionSections = [
    { type: "categories" as const, title: "Categories", description: "Group products by type", icon: Tags },
    { type: "variations" as const, title: "Variations", description: "Manage product sizes and styles", icon: Ruler },
    { type: "units" as const, title: "Units", description: "Set units used for stock counts", icon: Scale },
    { type: "vendors" as const, title: "Vendors", description: "Suppliers for purchase entries", icon: Truck },
  ];

  const getLogChanges = (log: ProductLog) => {
    if (log.action === "created") {
      return [`Product added: ${log.after?.name || log.productId}`];
    }
    if (log.action === "deleted") {
      return [`Product deleted: ${log.before?.name || log.productId}`];
    }
    if (!log.before || !log.after) return ["Product updated"];

    const changes: string[] = [];
    if (log.before.name !== log.after.name) {
      changes.push(`Name: ${log.before.name} → ${log.after.name}`);
    }
    if (log.before.category !== log.after.category) {
      changes.push(`Category: ${log.before.category} → ${log.after.category}`);
    }

    log.before.variations.forEach((before) => {
      const after = log.after?.variations.find((variation) => variation.id === before.id);
      const beforeLabel = `${before.preset} / ${before.unit}`;
      if (!after) {
        changes.push(`${beforeLabel} removed · Price: ${before.price}`);
        return;
      }
      const afterLabel = `${after.preset} / ${after.unit}`;
      if (before.price !== after.price) {
        changes.push(
          `${beforeLabel === afterLabel ? afterLabel : `${beforeLabel} → ${afterLabel}`}: ${before.price} → ${after.price}`,
        );
      } else if (beforeLabel !== afterLabel) {
        changes.push(`${beforeLabel} → ${afterLabel}`);
      }
    });

    log.after.variations.forEach((after) => {
      if (!log.before?.variations.some((variation) => variation.id === after.id)) {
        changes.push(`Added ${after.preset} / ${after.unit} · Price: ${after.price}`);
      }
    });

    return changes.length ? changes : ["No product details changed"];
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-deep-900 via-blue-deep-800 to-slate-900">
      <InventoryWelcomePopup onNavigate={setView} />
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
              onClick={() => setView("overview")}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                view === "overview"
                  ? "bg-blue-500/20 text-cyan-300"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              <span>Overview</span>
            </button>
            <button
              type="button"
              onClick={() => setView("notifications")}
              className={`mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                view === "notifications"
                  ? "bg-blue-500/20 text-cyan-300"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Bell className="h-4 w-4 shrink-0" />
              <span>Notifications</span>
            </button>
            <button
              type="button"
              onClick={() => setView("live-stock")}
              className={`mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                view === "live-stock"
                  ? "bg-blue-500/20 text-cyan-300"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Activity className="h-4 w-4 shrink-0" />
              <span>Live Stock</span>
            </button>
            <button
              type="button"
              onClick={() => setView("purchases")}
              className={`mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                view === "purchases"
                  ? "bg-blue-500/20 text-cyan-300"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <ShoppingCart className="h-4 w-4 shrink-0" />
              <span>Purchases</span>
            </button>
            <button
              type="button"
              onClick={() => setView("stock-transfer")}
              className={`mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                view === "stock-transfer"
                  ? "bg-blue-500/20 text-cyan-300"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0" />
              <span>Stock Transfer</span>
            </button>
            <button
              type="button"
              onClick={() => setView("closing-stock")}
              className={`mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                view === "closing-stock"
                  ? "bg-blue-500/20 text-cyan-300"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <ClipboardList className="h-4 w-4 shrink-0" />
              <span>Closing Stock</span>
            </button>
            <button
              type="button"
              onClick={() => setView("variation-report")}
              className={`mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                view === "variation-report"
                  ? "bg-blue-500/20 text-cyan-300"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Scale className="h-4 w-4 shrink-0" />
              <span>Variation Report</span>
            </button>
            <button
              type="button"
              onClick={() => setView("products")}
              className={`mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                view === "products"
                  ? "bg-blue-500/20 text-cyan-300"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Boxes className="h-4 w-4 shrink-0" />
              <span>Product Master</span>
            </button>
            <button
              type="button"
              onClick={() => setView("warehouses")}
              className={`mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                view === "warehouses" || view === "warehouse-form"
                  ? "bg-blue-500/20 text-cyan-300"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Building2 className="h-4 w-4 shrink-0" />
              <span>Warehouse Master</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOptionError("");
                setView("options");
              }}
              className={`mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                view === "options"
                  ? "bg-blue-500/20 text-cyan-300"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Settings2 className="h-4 w-4 shrink-0" />
              <span>Manage Options</span>
            </button>
          </nav>
        </aside>

        <main
          className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8"
          aria-label="Inventory content"
        >
          <div className="mx-auto w-full max-w-6xl">
            {view === "overview" ? (
              <InventoryOverview totalProducts={products.length} totalWarehouses={warehouses.length} totalCategories={categories.length} />
            ) : view === "notifications" ? (
              <InventoryNotifications onStockChanged={refreshStock} />
            ) : view === "closing-stock" ? (
              <InventoryClosingStock products={products} warehouses={warehouses} stock={stockBalances} onStockChanged={refreshStock} />
            ) : view === "variation-report" ? (
              <InventoryVariationReport />
            ) : view === "stock-transfer" ? (
              <InventoryStockTransfer warehouses={warehouses} stock={stockBalances} onStockChanged={refreshStock} />
            ) : view === "live-stock" ? (
              <InventoryLiveStock products={products} warehouses={warehouses} stock={stockBalances} />
            ) : view === "products" ? (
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

                <div className="mb-4 max-w-xs">
                  <Select value={productCategoryFilter} onValueChange={setProductCategoryFilter}>
                    <SelectTrigger aria-label="Filter products by category" className="border-slate-600 bg-slate-950/60 text-white"><SelectValue /></SelectTrigger>
                    <SelectContent className="border-slate-700 bg-slate-900 text-white">
                      <SelectItem value="all">All categories</SelectItem>
                      {categories.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                    </SelectContent>
                  </Select>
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
                        {productPager.pageItems.map((product) => (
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
                        {visibleProducts.length === 0 && (
                          <tr>
                            <td
                              colSpan={4}
                              className="px-5 py-16 text-center text-slate-400"
                            >
                              <PackagePlus className="mx-auto mb-3 h-8 w-8 text-slate-500" />
                              <p className="font-medium text-slate-300">
                                {products.length ? "No products in this category" : "No products yet"}
                              </p>
                              <p className="mt-1 text-sm">
                                {products.length ? "Choose another category to see its products." : "Add your first product to get started."}
                              </p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <TablePagination pager={productPager} />
                </div>
              </section>
            ) : view === "purchases" ? (
              <InventoryPurchases
                products={products}
                warehouses={warehouses}
                categories={categories}
                units={unitOptions}
                onStockUpdated={refreshStock}
                onSaveProducts={(changes, nextCategories) => {
                  setProducts((current) => current
                    .map((product) => changes.find((change) => change.product.id === product.id)?.product || product)
                    .concat(changes.filter((change) => !change.before).map((change) => change.product)));
                  setCategories(nextCategories);
                  setLogs((current) => [
                    ...changes.map(({ product, before }) => ({
                      id: `${Date.now()}-${Math.random()}`,
                      productId: product.id,
                      action: before ? "updated" as const : "created" as const,
                      actor: getLogActor(),
                      timestamp: new Date().toISOString(),
                      before,
                      after: product,
                    })),
                    ...current,
                  ]);
                }}
              />
            ) : view === "warehouses" ? (
              <section>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Inventory locations</p>
                    <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Warehouse Master</h1>
                    <p className="mt-1 text-sm text-slate-400">Manage the locations where your inventory is held.</p>
                  </div>
                  <Button
                    type="button"
                    onClick={openNewWarehouseForm}
                    className="bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                  >
                    <Plus className="mr-2 h-4 w-4" /> Add Warehouse
                  </Button>
                </div>
                <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl backdrop-blur-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400">
                        <tr>
                          <th className="px-5 py-4 font-medium">Warehouse</th>
                          <th className="px-5 py-4 font-medium">Warehouse ID</th>
                          <th className="px-5 py-4 font-medium">Address</th>
                          <th className="px-5 py-4 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/80">
                        {warehousePager.pageItems.map((warehouse) => (
                          <tr key={warehouse.id} className="text-slate-200">
                            <td className="px-5 py-4 font-medium text-white">{warehouse.name}</td>
                            <td className="whitespace-nowrap px-5 py-4 font-mono text-cyan-300">{warehouse.id}</td>
                            <td className="px-5 py-4 text-slate-300">{warehouse.address}</td>
                            <td className="px-5 py-4">
                              <div className="flex justify-end gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => editWarehouse(warehouse)}
                                  className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
                                  aria-label={`Edit ${warehouse.name}`}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => deleteWarehouse(warehouse.id)}
                                  className="border-red-900/70 bg-red-950/40 text-red-300 hover:bg-red-900/70 hover:text-white"
                                  aria-label={`Delete ${warehouse.name}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {warehouses.length === 0 && (
                          <tr>
                            <td colSpan={4} className="px-5 py-16 text-center text-slate-400">
                              <Building2 className="mx-auto mb-3 h-8 w-8 text-slate-500" />
                              <p className="font-medium text-slate-300">No warehouses yet</p>
                              <p className="mt-1 text-sm">Add a warehouse to start organizing inventory locations.</p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <TablePagination pager={warehousePager} />
                </div>
              </section>
            ) : view === "warehouse-form" ? (
              <section className="mx-auto max-w-3xl">
                <div className="mb-5 flex items-center gap-3 sm:mb-6">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setView("warehouses")}
                    className="text-slate-300 hover:bg-slate-800 hover:text-white"
                    aria-label="Back to warehouses"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                  <div>
                    <h1 className="text-2xl font-bold text-white sm:text-3xl">
                      {editingWarehouseId ? "Edit Warehouse" : "Add Warehouse"}
                    </h1>
                    <p className="mt-1 text-sm text-slate-400">Add a location and its address to your inventory.</p>
                  </div>
                </div>
                <form onSubmit={saveWarehouse} className="space-y-6 rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-xl backdrop-blur-sm sm:p-6">
                  <div className="flex items-center justify-between border-b border-slate-700 pb-4">
                    <div>
                      <h2 className="font-semibold text-white">Warehouse details</h2>
                      <p className="mt-1 text-xs text-slate-400">Name, warehouse ID, and address are required.</p>
                    </div>
                    <Building2 className="h-5 w-5 text-cyan-300" />
                  </div>
                  {warehouseError && (
                    <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{warehouseError}</p>
                  )}
                  <label className="block space-y-2 text-sm font-medium text-slate-300">
                    Warehouse name
                    <Input
                      value={warehouseName}
                      onChange={(event) => setWarehouseName(event.target.value)}
                      placeholder="e.g. Main Warehouse"
                      required
                      className="border-slate-600 bg-slate-950/60 text-white placeholder:text-slate-500"
                    />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-2 text-sm font-medium text-slate-300">
                      Warehouse ID
                      <Input
                        value={warehouseId}
                        onChange={(event) => setWarehouseId(event.target.value)}
                        required
                        className="border-slate-600 bg-slate-950/60 font-mono text-cyan-300"
                      />
                      <span className="block text-xs font-normal text-slate-400">Generated automatically; you can edit it before saving.</span>
                    </label>
                    <div className="hidden sm:block" />
                  </div>
                  <label className="block space-y-2 text-sm font-medium text-slate-300">
                    <span className="flex items-center gap-2"><MapPin className="h-4 w-4 text-cyan-300" /> Address</span>
                    <textarea
                      value={warehouseAddress}
                      onChange={(event) => setWarehouseAddress(event.target.value)}
                      placeholder="Enter the complete address"
                      required
                      rows={4}
                      className={`${fieldClass} h-auto min-h-28 resize-y py-3`}
                    />
                  </label>
                  <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-700 pt-4 sm:flex-row">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setView("warehouses")}
                      className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
                    >
                      Cancel
                    </Button>
                    <Button type="submit" className="bg-cyan-500 text-slate-950 hover:bg-cyan-400">
                      <Save className="mr-2 h-4 w-4" />
                      {editingWarehouseId ? "Save Changes" : "Save Warehouse"}
                    </Button>
                  </div>
                </form>
              </section>
            ) : view === "options" ? (
              <section>
                <div className="mb-6">
                  <h1 className="text-2xl font-bold text-white sm:text-3xl">Manage Options</h1>
                  <p className="mt-1 text-sm text-slate-400">
                    Edit dropdown choices used across your products.
                  </p>
                </div>
                {optionError && (
                  <p role="alert" className="mb-4 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">
                    {optionError}
                  </p>
                )}
                <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
                  {optionSections.map((section) => {
                    const Icon = section.icon;
                    const values = getOptionValues(section.type);
                    return (
                      <article key={section.type} className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 shadow-lg backdrop-blur-sm sm:p-5">
                        <header className="mb-4 flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300">
                              <Icon className="h-4 w-4" />
                            </div>
                            <div>
                              <h2 className="font-semibold text-white">{section.title}</h2>
                              <p className="text-xs text-slate-400">{section.description}</p>
                            </div>
                          </div>
                          <span className="rounded-full bg-slate-800 px-2 py-1 text-xs text-slate-300">{values.length}</span>
                        </header>
                        <div className="mb-3 flex gap-2">
                          <Input
                            value={optionInputs[section.type]}
                            onChange={(event) =>
                              setOptionInputs((current) => ({
                                ...current,
                                [section.type]: event.target.value,
                              }))
                            }
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                addManagedOption(section.type);
                              }
                            }}
                            placeholder={`Add ${section.type === "categories" ? "category" : section.type === "variations" ? "variation" : section.type === "units" ? "unit" : "vendor"}`}
                            className="h-9 border-slate-600 bg-slate-950/60 text-sm text-white placeholder:text-slate-500"
                            aria-label={`Add ${section.title.toLowerCase()}`}
                          />
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => addManagedOption(section.type)}
                            className="shrink-0 bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                          >
                            <Plus className="h-4 w-4" />
                            <span className="ml-1 hidden sm:inline">Add</span>
                          </Button>
                        </div>
                        <div className="max-h-[28rem] space-y-1 overflow-y-auto">
                          {values.map((value) => (
                            <div key={value} className="flex min-h-10 items-center gap-2 rounded-lg px-2 hover:bg-slate-800/70">
                              {optionEditor?.type === section.type && optionEditor.value === value ? (
                                <>
                                  <Input
                                    autoFocus
                                    value={optionEditor.text}
                                    onChange={(event) =>
                                      setOptionEditor({ ...optionEditor, text: event.target.value })
                                    }
                                    onKeyDown={(event) => {
                                      if (event.key === "Enter") saveOptionEdit();
                                      if (event.key === "Escape") setOptionEditor(null);
                                    }}
                                    className="h-8 border-slate-600 bg-slate-950/60 text-sm text-white"
                                    aria-label={`Rename ${value}`}
                                  />
                                  <Button type="button" size="icon" variant="ghost" onClick={saveOptionEdit} className="h-8 w-8 text-cyan-300 hover:bg-slate-700 hover:text-white" aria-label="Save option">
                                    <Save className="h-4 w-4" />
                                  </Button>
                                  <Button type="button" size="icon" variant="ghost" onClick={() => setOptionEditor(null)} className="h-8 w-8 text-slate-300 hover:bg-slate-700 hover:text-white" aria-label="Cancel rename">
                                    <X className="h-4 w-4" />
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <span className="min-w-0 flex-1 break-words text-sm text-slate-200">{value}</span>
                                  {section.type !== "vendors" && (
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => {
                                        setOptionError("");
                                        setOptionEditor({ type: section.type, value, text: value });
                                      }}
                                      className="h-8 w-8 text-slate-300 hover:bg-slate-700 hover:text-white"
                                      aria-label={`Edit ${value}`}
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => deleteManagedOption(section.type, value)}
                                    className="h-8 w-8 text-red-300 hover:bg-red-950/60 hover:text-red-200"
                                    aria-label={`Delete ${value}`}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
                            </div>
                          ))}
                          {values.length === 0 && (
                            <p className="px-2 py-5 text-center text-sm text-slate-500">No options yet.</p>
                          )}
                        </div>
                      </article>
                    );
                  })}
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
                          <time className="text-xs text-slate-400">{new Date(log.timestamp).toLocaleString()}</time>
                        </div>
                        <div className="space-y-1.5 pt-3">
                          {getLogChanges(log).map((change, index) => (
                            <p key={`${log.id}-${index}`} className="break-words text-sm text-slate-200">
                              {change} <span className="text-slate-400">· By {log.actor || "Unknown user"}</span>
                            </p>
                          ))}
                        </div>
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
                          {variationOptions.map((preset) => (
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
                          {unitOptions.map((unit) => (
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
                                  {variationOptions.map((preset) => (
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
                                  {unitOptions.map((unit) => (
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
