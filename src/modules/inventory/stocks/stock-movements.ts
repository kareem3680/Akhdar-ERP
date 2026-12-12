import type { EntityManager } from 'typeorm';
import { stockStatus } from './stock-status.js';
import {
  StockTransaction,
  type StockTransactionType,
} from './stock-transaction.entity.js';
import { Stock } from './stock.entity.js';

export type StockLocation =
  | { productId: string; inventoryId: string }
  | { productId: string; mobileStockId: string };

export interface StockMovement {
  type: StockTransactionType;
  referenceId: string;
  referenceType: string;
  notes?: string;
  performedById: string;
}

/** The stock of a product at a location, locked for the rest of the transaction. */
export function lockStockAt(
  manager: EntityManager,
  location: StockLocation,
): Promise<Stock | null> {
  return manager.findOne(Stock, {
    where: location,
    lock: { mode: 'pessimistic_write' },
  });
}

/**
 * Adds `units` (negative to remove) to the product's stock at the location, creating the
 * stock (legacy defaults: minimum 10, maximum 1000) when it has none, keeps the status in
 * line with the quantity, and appends the movement to the stock's history. Call it inside
 * a transaction; the caller checks that a removal does not overdraw the stock.
 */
export async function moveStock(
  manager: EntityManager,
  location: StockLocation,
  units: number,
  movement: StockMovement,
): Promise<Stock> {
  let stock = await lockStockAt(manager, location);
  if (stock) {
    stock.quantity += units;
    stock.status = stockStatus(stock);
    await manager.update(
      Stock,
      { id: stock.id },
      { quantity: stock.quantity, status: stock.status },
    );
  } else {
    const created = manager.create(Stock, {
      ...location,
      quantity: units,
      minQuantity: 10,
      maxQuantity: 1000,
      lastUpdatedById: movement.performedById,
    });
    created.status = stockStatus(created);
    stock = await manager.save(created);
  }
  const next = await manager
    .createQueryBuilder(StockTransaction, 'transaction')
    .select('COALESCE(MAX(transaction.position) + 1, 0)', 'next')
    .where('transaction.stockId = :stockId', { stockId: stock.id })
    .getRawOne<{ next: number | string }>();
  await manager.save(
    manager.create(StockTransaction, {
      stockId: stock.id,
      position: Number(next?.next ?? 0),
      type: movement.type,
      quantity: units,
      referenceId: movement.referenceId,
      referenceType: movement.referenceType,
      notes: movement.notes ?? null,
      performedById: movement.performedById,
    }),
  );
  return stock;
}
