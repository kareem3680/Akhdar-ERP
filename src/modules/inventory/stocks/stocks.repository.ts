import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, type EntityManager, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { Product } from '../../product/products/product.entity.js';
import { Inventory } from '../inventories/inventory.entity.js';
import { stockStatus } from './stock-status.js';
import { Stock } from './stock.entity.js';

/** Why a stock write was refused, or its result. */
export type StockWrite =
  | { ok: true; stock: Stock }
  | { ok: false; reason: 'capacity'; available: number }
  | { ok: false; reason: 'inventory' | 'stock' };

const lockInventory = (manager: EntityManager, id: string) =>
  manager.findOne(Inventory, {
    where: { id },
    lock: { mode: 'pessimistic_write' },
  });

const lockStock = (manager: EntityManager, id: string) =>
  manager.findOne(Stock, {
    where: { id },
    lock: { mode: 'pessimistic_write' },
  });

/**
 * Stocks and the inventory's remaining `capacity`, which legacy lowered by every unit
 * stored and raised by every unit removed. Both change in one transaction, with the
 * inventory and stock rows locked, so concurrent writes cannot overdraw the capacity.
 */
@Injectable()
export class StocksRepository {
  constructor(
    @InjectRepository(Stock)
    private readonly stocks: Repository<Stock>,
    private readonly dataSource: DataSource,
  ) {}

  findWithReferences(id: string): Promise<Stock | null> {
    return this.stocks.findOne({
      where: { id },
      relations: {
        product: true,
        inventory: true,
        lastUpdatedBy: true,
        transactions: true,
      },
    });
  }

  inventoryExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(Inventory).existsBy({ id });
  }

  productExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(Product).existsBy({ id });
  }

  existsIn(inventoryId: string, productId: string): Promise<boolean> {
    return this.stocks.existsBy({ inventoryId, productId });
  }

  create(
    inventoryId: string,
    values: Pick<Stock, 'productId' | 'quantity'> &
      Partial<Pick<Stock, 'minQuantity' | 'maxQuantity'>>,
  ): Promise<StockWrite> {
    return this.dataSource.transaction(async (manager) => {
      const inventory = await lockInventory(manager, inventoryId);
      if (!inventory) return { ok: false, reason: 'inventory' };
      if (values.quantity > inventory.capacity) {
        return { ok: false, reason: 'capacity', available: inventory.capacity };
      }
      await manager.update(
        Inventory,
        { id: inventoryId },
        { capacity: inventory.capacity - values.quantity },
      );
      const stock = manager.create(Stock, {
        ...values,
        inventoryId,
        minQuantity: values.minQuantity ?? 10,
        maxQuantity: values.maxQuantity ?? 1000,
      });
      stock.status = stockStatus(stock);
      return { ok: true, stock: await manager.save(stock) };
    });
  }

  update(
    id: string,
    changes: Partial<Pick<Stock, 'quantity' | 'minQuantity' | 'maxQuantity'>>,
  ): Promise<StockWrite> {
    return this.dataSource.transaction(async (manager) => {
      const stock = await lockStock(manager, id);
      if (!stock) return { ok: false, reason: 'stock' };
      if (changes.quantity !== undefined && stock.inventoryId) {
        const inventory = await lockInventory(manager, stock.inventoryId);
        const difference = changes.quantity - stock.quantity;
        if (inventory) {
          if (difference > inventory.capacity) {
            return {
              ok: false,
              reason: 'capacity',
              available: inventory.capacity,
            };
          }
          await manager.update(
            Inventory,
            { id: inventory.id },
            { capacity: inventory.capacity - difference },
          );
        }
      }
      const next = Object.assign(stock, changes);
      next.status = stockStatus(next);
      await manager.update(
        Stock,
        { id },
        {
          quantity: next.quantity,
          minQuantity: next.minQuantity,
          maxQuantity: next.maxQuantity,
          status: next.status,
        },
      );
      return {
        ok: true,
        stock: await manager.findOneOrFail(Stock, {
          where: { id },
          relations: { transactions: true },
        }),
      };
    });
  }

  /** Deletes the stock and gives its units back to the inventory's capacity. */
  delete(id: string): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const stock = await lockStock(manager, id);
      if (!stock) return false;
      if (stock.inventoryId) {
        await manager.increment(
          Inventory,
          { id: stock.inventoryId },
          'capacity',
          stock.quantity,
        );
      }
      await manager.delete(Stock, { id });
      return true;
    });
  }

  page(inventoryId: string, query: RawQuery): Promise<Page<Stock>> {
    return findPage(this.stocks, query, {
      relations: ['transactions'],
      scope: (qb, alias) =>
        qb.andWhere(`${alias}.inventoryId = :inventoryId`, { inventoryId }),
    });
  }
}
