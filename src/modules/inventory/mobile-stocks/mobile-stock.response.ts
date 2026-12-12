import type { Stock } from '../stocks/stock.entity.js';
import type { MobileStock } from './mobile-stock.entity.js';

/** The legacy `sanitizeMobileStock` fields. */
export const toMobileStockResponse = (mobileStock: MobileStock) => ({
  id: mobileStock.id,
  representative: mobileStock.representative,
  capacity: mobileStock.capacity,
  name: mobileStock.name,
  year: mobileStock.year,
  brand: mobileStock.brand,
  createdAt: mobileStock.createdAt,
  updatedAt: mobileStock.updatedAt,
});

const count = (stocks: Stock[], status: Stock['status']) =>
  stocks.filter((stock) => stock.status === status).length;

function capacity(mobileStock: MobileStock, used: number) {
  return {
    used,
    available: Math.max(0, mobileStock.capacity - used),
    percentage:
      mobileStock.capacity > 0
        ? Math.min(
            100,
            Math.max(0, Math.round((used / mobileStock.capacity) * 100)),
          )
        : 0,
  };
}

const totals = (stocks: Stock[]) => ({
  totalItems: stocks.length,
  totalQuantity: stocks.reduce((sum, stock) => sum + stock.quantity, 0),
  totalValue: stocks.reduce(
    (sum, stock) => sum + stock.quantity * (stock.product?.wholesalePrice ?? 0),
    0,
  ),
});

/** A list item: the stock it holds (units > 0) summed up, and its three largest products. */
export function toMobileStockSummary(
  mobileStock: MobileStock,
  stocks: Stock[],
) {
  const sums = totals(stocks);
  return {
    ...toMobileStockResponse(mobileStock),
    inventorySummary: {
      ...sums,
      lowStockCount: count(stocks, 'low-stock'),
      outOfStockCount: count(stocks, 'out-of-stock'),
    },
    topProducts: [...stocks]
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 3)
      .map((stock) => ({
        product: {
          id: stock.productId,
          name: stock.product?.name,
          code: stock.product?.code,
        },
        quantity: stock.quantity,
        status: stock.status,
      })),
    capacityUsage: capacity(mobileStock, sums.totalQuantity),
  };
}

/** The single read: every product it holds, with its five latest movements. */
export function toMobileStockDetail(mobileStock: MobileStock, stocks: Stock[]) {
  const items = stocks.map((stock) => ({
    product: {
      id: stock.productId,
      name: stock.product?.name,
      code: stock.product?.code,
      category: stock.product?.categoryId,
      wholesalePrice: stock.product?.wholesalePrice,
      retailPrice: stock.product?.retailPrice,
      unit: stock.product?.unit,
    },
    quantity: stock.quantity,
    status: stock.status,
    minQuantity: stock.minQuantity,
    maxQuantity: stock.maxQuantity,
    lastUpdated: stock.updatedAt,
    transactions: [...(stock.transactions ?? [])]
      .sort((a, b) => a.position - b.position)
      .slice(-5)
      .map((transaction) => ({
        type: transaction.type,
        quantity: transaction.quantity,
        referenceId: transaction.referenceId,
        referenceType: transaction.referenceType,
        notes: transaction.notes,
        performedBy: transaction.performedById,
        date: transaction.date,
      })),
  }));
  const sums = totals(stocks);
  const byStatus = (status: Stock['status']) =>
    items.filter((item) => item.status === status);
  return {
    ...toMobileStockResponse(mobileStock),
    inventory: {
      items,
      statistics: {
        ...sums,
        lowStockCount: count(stocks, 'low-stock'),
        outOfStockCount: count(stocks, 'out-of-stock'),
        inStockCount: count(stocks, 'in-stock'),
        overstockCount: count(stocks, 'overstock'),
      },
      itemsByStatus: {
        inStock: byStatus('in-stock'),
        lowStock: byStatus('low-stock'),
        outOfStock: byStatus('out-of-stock'),
        overstock: byStatus('overstock'),
      },
      capacityInfo: {
        total: mobileStock.capacity,
        ...capacity(mobileStock, sums.totalQuantity),
      },
    },
  };
}
