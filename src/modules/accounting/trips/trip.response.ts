import { compact } from '../../../common/utils/compact.js';
import type { StockTransaction } from '../../inventory/stocks/stock-transaction.entity.js';
import type { Stock } from '../../inventory/stocks/stock.entity.js';
import type { Trip } from './trip.entity.js';

/** How a trip is read: after a write (ids), in the list, or alone. */
export type TripView = 'write' | 'list' | 'detail';

const ZERO_STATS = {
  totalItems: 0,
  totalQuantity: 0,
  totalValue: 0,
  totalRetailValue: 0,
  totalCostValue: 0,
  lowStockCount: 0,
  outOfStockCount: 0,
  inStockCount: 0,
  overstockCount: 0,
};

/** The legacy car inventory: what the car holds (units > 0), with its latest transfers. */
function transferredProducts(stocks: Stock[]) {
  return stocks.map((stock) => ({
    stockId: stock.id,
    product: compact({
      id: stock.productId,
      name: stock.product?.name,
      code: stock.product?.code,
      category: stock.product?.categoryId,
      description: stock.product?.description,
      wholesalePrice: stock.product?.wholesalePrice,
      retailPrice: stock.product?.retailPrice,
      unit: stock.product?.unit,
    }),
    quantity: stock.quantity,
    status: stock.status,
    minQuantity: stock.minQuantity,
    maxQuantity: stock.maxQuantity,
    lastUpdated: stock.updatedAt,
    addedAt: stock.createdAt,
    transferHistory: latestTransfers(stock.transactions ?? []),
  }));
}

const latestTransfers = (transactions: StockTransaction[]) =>
  transactions
    .filter((transaction) => transaction.type === 'transfer')
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, 5)
    .map((transaction) =>
      compact({
        _id: transaction.id,
        type: transaction.type,
        quantity: transaction.quantity,
        referenceId: transaction.referenceId,
        referenceType: transaction.referenceType,
        notes: transaction.notes,
        performedBy: transaction.performedById,
        date: transaction.date,
      }),
    );

type Item = ReturnType<typeof transferredProducts>[number];

function statistics(items: Item[]) {
  if (items.length === 0) return ZERO_STATS;
  const sum = (price: (item: Item) => number) =>
    items.reduce((total, item) => total + item.quantity * price(item), 0);
  const count = (status: Stock['status']) =>
    items.filter((item) => item.status === status).length;
  return {
    totalItems: items.length,
    totalQuantity: sum(() => 1),
    totalValue: sum((item) => item.product.wholesalePrice ?? 0),
    totalRetailValue: sum((item) => item.product.retailPrice ?? 0),
    // Products carry no cost price, so legacy always summed it to 0.
    totalCostValue: 0,
    lowStockCount: count('low-stock'),
    outOfStockCount: count('out-of-stock'),
    inStockCount: count('in-stock'),
    overstockCount: count('overstock'),
  };
}

function capacity(total: number, used: number) {
  return {
    total,
    used,
    available: Math.max(0, total - used),
    percentage:
      total > 0
        ? Math.min(100, Math.max(0, Math.round((used / total) * 100)))
        : 0,
  };
}

/** The populated car with its inventory: a summary in the list, the breakdown alone. */
function carWithInventory(trip: Trip, view: TripView, stocks: Stock[]) {
  const car = trip.car;
  if (!car) return trip.carId;
  const base = {
    _id: car.id,
    representative: car.representative,
    capacity: car.capacity,
    name: car.name,
    year: car.year,
    brand: car.brand,
  };
  const items = transferredProducts(stocks);
  const stats = statistics(items);
  if (view === 'list') {
    return {
      ...base,
      inventorySummary: {
        totalItems: stats.totalItems,
        totalQuantity: stats.totalQuantity,
        totalValue: stats.totalValue,
        totalRetailValue: stats.totalRetailValue,
        lowStockCount: stats.lowStockCount,
        outOfStockCount: stats.outOfStockCount,
        inStockCount: stats.inStockCount,
        overstockCount: stats.overstockCount,
      },
      inventory: { transferredProducts: items, statistics: stats },
      capacityUsage: capacity(car.capacity, stats.totalQuantity),
    };
  }
  const byStatus = (status: Stock['status']) =>
    items.filter((item) => item.status === status);
  const categoryStats: Record<
    string,
    { count: number; totalQuantity: number; totalValue: number }
  > = {};
  for (const item of items) {
    const category = item.product.category ?? 'Uncategorized';
    const entry = (categoryStats[category] ??= {
      count: 0,
      totalQuantity: 0,
      totalValue: 0,
    });
    entry.count++;
    entry.totalQuantity += item.quantity;
    entry.totalValue += item.quantity * (item.product.wholesalePrice ?? 0);
  }
  return {
    ...base,
    inventory: {
      transferredProducts: items,
      itemsByStatus: {
        inStock: byStatus('in-stock'),
        lowStock: byStatus('low-stock'),
        outOfStock: byStatus('out-of-stock'),
        overstock: byStatus('overstock'),
      },
      categoryStats,
      statistics: stats,
    },
    capacityInfo: capacity(car.capacity, stats.totalQuantity),
  };
}

/**
 * The legacy `sanitizeTrip` shape. Writes answer ids; reads answer the populated
 * representative, car (with the car's inventory) and products, as legacy selected them.
 */
export function toTripResponse(
  trip: Trip,
  view: TripView = 'write',
  carStock: Stock[] = [],
) {
  const representative = trip.representative;
  return compact({
    id: trip.id,
    representative:
      view !== 'write' && representative
        ? { _id: representative.id, region: representative.region }
        : trip.representativeId,
    car: view === 'write' ? trip.carId : carWithInventory(trip, view, carStock),
    driver: trip.driver,
    location: trip.location,
    date: trip.date,
    expenseses: trip.expenseses,
    sales: trip.sales,
    status: trip.status,
    tripNumber: trip.tripNumber,
    products: [...(trip.products ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((line) =>
        compact({
          _id: line.id,
          product:
            view !== 'write' && line.product
              ? compact({
                  _id: line.product.id,
                  name: line.product.name,
                  code: line.product.code,
                  category: line.product.categoryId,
                  ...(view === 'detail'
                    ? {
                        description: line.product.description,
                        wholesalePrice: line.product.wholesalePrice,
                        retailPrice: line.product.retailPrice,
                        unit: line.product.unit,
                      }
                    : {}),
                })
              : line.productId,
          quantity: line.quantity,
          price: line.price,
          total: line.total,
          notes: line.notes,
          status: line.status,
          returnedQuantity: line.returnedQuantity,
        }),
      ),
    totalProductsValue: trip.totalProductsValue,
    loadedAt: trip.loadedAt,
    completedAt: trip.completedAt,
    createdAt: trip.createdAt,
    updatedAt: trip.updatedAt,
  });
}
