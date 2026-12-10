import { InventoryPurchase } from "../models/InventoryPurchase";
import { InventoryTransfer } from "../models/InventoryTransfer";
import { InventoryClosingStock } from "../models/InventoryClosingStock";

export type StockBalance = {
  productId: string;
  productName: string;
  category: string;
  warehouseId: string;
  warehouseName: string;
  variation: string;
  unit: string;
  quantity: number;
};

type BalanceIdentity = Pick<StockBalance, "productId" | "warehouseId" | "variation" | "unit">;

export const balanceKey = (balance: BalanceIdentity) =>
  [balance.warehouseId, balance.productId, balance.variation, balance.unit].join("|");

export async function computeStockBalances(): Promise<StockBalance[]> {
  const purchaseBalances: StockBalance[] = await InventoryPurchase.aggregate([
    { $match: { status: "Approved" } },
    { $unwind: "$items" },
    { $group: {
      _id: {
        productId: "$items.productId",
        productName: "$items.productName",
        category: "$items.category",
        warehouseId: "$warehouseId",
        warehouseName: "$warehouseName",
        variation: "$items.variation",
        unit: "$items.unit",
      },
      quantity: { $sum: "$items.quantity" },
    } },
    { $project: {
      _id: 0,
      productId: "$_id.productId",
      productName: "$_id.productName",
      category: "$_id.category",
      warehouseId: "$_id.warehouseId",
      warehouseName: "$_id.warehouseName",
      variation: "$_id.variation",
      unit: "$_id.unit",
      quantity: 1,
    } },
  ]);

  const byKey = new Map(purchaseBalances.map((balance) => [balanceKey(balance), { ...balance }]));

  const adjust = (warehouseId: string, warehouseName: string, line: Omit<StockBalance, "warehouseId" | "warehouseName" | "quantity">, delta: number) => {
    const identity: StockBalance = { ...line, warehouseId, warehouseName, quantity: 0 };
    const current = byKey.get(balanceKey(identity)) ?? identity;
    current.quantity += delta;
    byKey.set(balanceKey(identity), current);
  };

  const transfers = await InventoryTransfer.find({ status: { $ne: "Pending" } }).lean();
  for (const transfer of transfers) {
    for (const line of transfer.lines) {
      adjust(transfer.fromWarehouseId, transfer.fromWarehouseName, line, -line.totalQuantity);
      adjust(transfer.toWarehouseId, transfer.toWarehouseName, line, line.totalQuantity);
    }
  }

  const closings = await InventoryClosingStock.find({ status: "Approved" }).lean();
  for (const closing of closings) {
    for (const line of closing.lines) {
      adjust(closing.warehouseId, closing.warehouseName, line, line.countedQuantity - line.systemQuantity);
    }
  }

  return [...byKey.values()];
}
