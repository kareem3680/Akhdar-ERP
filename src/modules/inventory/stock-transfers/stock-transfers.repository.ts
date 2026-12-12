import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  type EntityManager,
  In,
  QueryFailedError,
  Repository,
} from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import { Product } from '../../product/products/product.entity.js';
import { Inventory } from '../inventories/inventory.entity.js';
import { MobileStock } from '../mobile-stocks/mobile-stock.entity.js';
import { stockStatus } from '../stocks/stock-status.js';
import { StockTransaction } from '../stocks/stock-transaction.entity.js';
import { Stock } from '../stocks/stock.entity.js';
import { StockTransferItem } from './stock-transfer-item.entity.js';
import { StockTransfer } from './stock-transfer.entity.js';

export interface TransferInput {
  fromId: string;
  /** Exactly one of `toId` and `toMobileStockId` is set. */
  toId: string | null;
  toMobileStockId: string | null;
  products: { productId: string; unit: number }[];
  shippingCost: number;
  notes: string | null;
  userId: string;
}

export type TransferRefusal =
  | { reason: 'destination' | 'source' | 'capacity' }
  | { reason: 'missing' | 'insufficient'; productId: string };

export type TransferWrite =
  { ok: true; transfer: StockTransfer } | ({ ok: false } & TransferRefusal);

class Refused extends Error {
  constructor(readonly refusal: TransferRefusal) {
    super(refusal.reason);
  }
}

const REFERENCE_ATTEMPTS = 3;

const isReferenceClash = (error: unknown) =>
  isUniqueViolation(error) &&
  error instanceof QueryFailedError &&
  (error.driverError as { constraint?: unknown }).constraint ===
    'uq_stock_transfers_reference';

function lockedStock(
  manager: EntityManager,
  where: { productId: string; inventoryId?: string; mobileStockId?: string },
) {
  return manager.findOne(Stock, {
    where,
    lock: { mode: 'pessimistic_write' },
  });
}

async function nextPosition(
  manager: EntityManager,
  stockId: string,
): Promise<number> {
  const row = await manager
    .createQueryBuilder(StockTransaction, 'transaction')
    .select('COALESCE(MAX(transaction.position) + 1, 0)', 'next')
    .where('transaction.stockId = :stockId', { stockId })
    .getRawOne<{ next: number | string }>();
  return Number(row?.next ?? 0);
}

function dateParameter(name: string, raw: unknown): Date | undefined {
  if (typeof raw !== 'string' || raw === '') return undefined;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException(`🛑 Invalid value for ${name}: ${raw}`);
  }
  return date;
}

const single = (value: unknown): unknown =>
  Array.isArray(value) ? value[value.length - 1] : value;

/**
 * Transfers move units from an inventory's stock to another inventory or a mobile stock.
 * Everything happens in one transaction with the locations and stocks locked, so a
 * refused product leaves no earlier product moved and concurrent transfers cannot
 * overdraw a stock or the destination's capacity.
 */
@Injectable()
export class StockTransfersRepository {
  constructor(
    @InjectRepository(StockTransfer)
    private readonly transfers: Repository<StockTransfer>,
    private readonly dataSource: DataSource,
  ) {}

  async create(input: TransferInput): Promise<TransferWrite> {
    for (let attempt = 1; ; attempt++) {
      try {
        const transfer = await this.dataSource.transaction((manager) =>
          this.move(manager, input),
        );
        return { ok: true, transfer };
      } catch (error) {
        if (error instanceof Refused) return { ok: false, ...error.refusal };
        if (isReferenceClash(error) && attempt < REFERENCE_ATTEMPTS) continue;
        throw error;
      }
    }
  }

  private async move(
    manager: EntityManager,
    input: TransferInput,
  ): Promise<StockTransfer> {
    const inventoryIds = [input.fromId, input.toId].filter(
      (id): id is string => id !== null,
    );
    const inventories = await manager.find(Inventory, {
      where: { id: In(inventoryIds) },
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    const source = inventories.find(({ id }) => id === input.fromId);
    const destination = input.toId
      ? inventories.find(({ id }) => id === input.toId)
      : await manager.findOne(MobileStock, {
          where: { id: input.toMobileStockId ?? '' },
          lock: { mode: 'pessimistic_write' },
        });
    if (!destination) throw new Refused({ reason: 'destination' });
    if (!source) throw new Refused({ reason: 'source' });

    let destinationCapacity = input.toId
      ? (destination as Inventory).capacity
      : Number.POSITIVE_INFINITY;
    let moved = 0;
    const history: { stockId: string; quantity: number; notes: string }[] = [];

    for (const { productId, unit } of input.products) {
      const sourceStock = await lockedStock(manager, {
        productId,
        inventoryId: input.fromId,
      });
      if (!sourceStock) throw new Refused({ reason: 'missing', productId });
      if (sourceStock.quantity < unit) {
        throw new Refused({ reason: 'insufficient', productId });
      }
      if (destinationCapacity < unit) throw new Refused({ reason: 'capacity' });

      sourceStock.quantity -= unit;
      await manager.update(
        Stock,
        { id: sourceStock.id },
        { quantity: sourceStock.quantity, status: stockStatus(sourceStock) },
      );
      history.push({
        stockId: sourceStock.id,
        quantity: -unit,
        notes: `Transfer to ${destination.name}`,
      });

      let destinationStock = await lockedStock(manager, {
        productId,
        ...(input.toId
          ? { inventoryId: input.toId }
          : { mobileStockId: input.toMobileStockId ?? '' }),
      });
      if (destinationStock) {
        destinationStock.quantity += unit;
        await manager.update(
          Stock,
          { id: destinationStock.id },
          {
            quantity: destinationStock.quantity,
            status: stockStatus(destinationStock),
          },
        );
      } else {
        const created = manager.create(Stock, {
          productId,
          inventoryId: input.toId,
          mobileStockId: input.toMobileStockId,
          quantity: unit,
          minQuantity: 10,
          maxQuantity: 1000,
          lastUpdatedById: input.userId,
        });
        created.status = stockStatus(created);
        destinationStock = await manager.save(created);
      }
      history.push({
        stockId: destinationStock.id,
        quantity: unit,
        notes: `Transfer from ${source.name}`,
      });

      destinationCapacity -= unit;
      moved += unit;
    }

    const products = new Map(
      (
        await manager.findBy(Product, {
          id: In(input.products.map(({ productId }) => productId)),
        })
      ).map((product) => [product.id, product]),
    );
    const count = await manager.count(StockTransfer);
    const transfer = await manager.save(
      manager.create(StockTransfer, {
        status: 'delivered',
        reference: `TR-${Date.now()}-${count + 1}`,
        fromId: input.fromId,
        toId: input.toId,
        toMobileStockId: input.toMobileStockId,
        shippingCost: input.shippingCost,
        notes: input.notes,
        createdById: input.userId,
        products: input.products.map(({ productId, unit }, position) =>
          manager.create(StockTransferItem, {
            productId,
            unit,
            position,
            name: products.get(productId)?.name ?? null,
            code: products.get(productId)?.code ?? null,
          }),
        ),
      }),
    );

    for (const { stockId, quantity, notes } of history) {
      await manager.save(
        manager.create(StockTransaction, {
          stockId,
          position: await nextPosition(manager, stockId),
          type: 'transfer',
          quantity,
          referenceId: transfer.id,
          referenceType: 'StockTransfer',
          notes,
          performedById: input.userId,
        }),
      );
    }

    await manager.update(
      Inventory,
      { id: source.id },
      { capacity: source.capacity + moved },
    );
    if (input.toId) {
      await manager.update(
        Inventory,
        { id: input.toId },
        { capacity: destinationCapacity },
      );
    }
    return transfer;
  }

  /**
   * The legacy list filters: `destinationType`, `from`, `to` (inventories), `startDate`,
   * `endDate` and a `reference` fragment; the rest of the query is the usual list query.
   */
  page(query: RawQuery): Promise<Page<StockTransfer>> {
    const {
      from,
      to,
      reference,
      destinationType,
      startDate,
      endDate,
      ...rest
    } = query;
    const fromId = single(from);
    const toId = single(to);
    const fragment = single(reference);
    const type = single(destinationType);
    const start = dateParameter('startDate', single(startDate));
    const end = dateParameter('endDate', single(endDate));
    return findPage(this.transfers, rest, {
      relations: [
        'from',
        'to',
        'toMobileStock',
        'createdBy',
        'products',
        'products.product',
      ],
      scope: (qb, alias) => {
        if (type === 'inventory') qb.andWhere(`${alias}.toId IS NOT NULL`);
        if (type === 'mobile-stock') {
          qb.andWhere(`${alias}.toMobileStockId IS NOT NULL`);
        }
        if (typeof fromId === 'string' && fromId) {
          qb.andWhere(`${alias}.fromId = :fromId`, { fromId });
        }
        if (typeof toId === 'string' && toId) {
          qb.andWhere(`${alias}.toId = :toId`, { toId });
        }
        if (start) qb.andWhere(`${alias}.createdAt >= :start`, { start });
        if (end) qb.andWhere(`${alias}.createdAt <= :end`, { end });
        if (typeof fragment === 'string' && fragment) {
          qb.andWhere(`${alias}.reference ILIKE :reference`, {
            reference: `%${fragment.replace(/[\\%_]/g, (match) => `\\${match}`)}%`,
          });
        }
      },
    });
  }

  findDocument(id: string): Promise<StockTransfer | null> {
    return this.transfers.findOne({
      where: { id },
      relations: {
        from: true,
        to: true,
        toMobileStock: true,
        createdBy: true,
        products: { product: true },
      },
      order: { products: { position: 'ASC' } },
    });
  }
}
