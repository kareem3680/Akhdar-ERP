import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  type EntityManager,
  type FindOptionsRelations,
  In,
  IsNull,
  Not,
  QueryFailedError,
  Repository,
} from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import {
  monthBounds,
  monthlyNumber,
} from '../../../common/utils/monthly-number.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import { Customer } from '../../customer/customers/customer.entity.js';
import { Inventory } from '../../inventory/inventories/inventory.entity.js';
import {
  lockStockAt,
  moveStock,
} from '../../inventory/stocks/stock-movements.js';
import { StockTransaction } from '../../inventory/stocks/stock-transaction.entity.js';
import { Stock } from '../../inventory/stocks/stock.entity.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { Product } from '../../product/products/product.entity.js';
import { SaleOrderItem } from './sale-order-item.entity.js';
import { SaleOrder, type SaleOrderStatus } from './sale-order.entity.js';

export type OrderLine = Pick<
  SaleOrderItem,
  | 'productId'
  | 'name'
  | 'code'
  | 'quantity'
  | 'wholesalePrice'
  | 'retailPrice'
  | 'discount'
  | 'tax'
  | 'total'
  | 'inventoryId'
>;

export type StockRefusal =
  | { reason: 'missing' }
  | { reason: 'status'; status: SaleOrderStatus }
  | { reason: 'no-stock'; productId: string; inventoryId: string | null }
  | {
      reason: 'insufficient';
      productId: string;
      available: number;
      requested: number;
    }
  | { reason: 'capacity'; inventory: Inventory; requested: number };

export type StockResult =
  | { ok: true; order: SaleOrder; moved: boolean }
  | ({ ok: false } & StockRefusal);

class Refused extends Error {
  constructor(readonly refusal: StockRefusal) {
    super(refusal.reason);
  }
}

const NUMBER_ATTEMPTS = 3;

const REFERENCE_TYPE = 'SaleOrder';

const isNumberClash = (error: unknown) =>
  isUniqueViolation(error) &&
  error instanceof QueryFailedError &&
  (error.driverError as { constraint?: unknown }).constraint ===
    'uq_sale_orders_invoice_number';

export const byPosition = (lines: SaleOrderItem[] | undefined) =>
  [...(lines ?? [])].sort((a, b) => a.position - b.position);

const WITH_LINES = { products: true } as const;

/**
 * Sale orders. An order's stock leaves its inventories once and comes back only if it
 * left: whether it is out is read from the stock movements that reference the order.
 */
@Injectable()
export class SaleOrdersRepository {
  constructor(
    @InjectRepository(SaleOrder)
    private readonly orders: Repository<SaleOrder>,
    private readonly dataSource: DataSource,
  ) {}

  customerExists(id: string): Promise<boolean> {
    return this.dataSource
      .getRepository(Customer)
      .existsBy({ id, isDeleted: false });
  }

  organizationExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(Organization).existsBy({ id });
  }

  async products(ids: string[]): Promise<Product[]> {
    if (ids.length === 0) return [];
    return this.dataSource.getRepository(Product).findBy({ id: In(ids) });
  }

  async inventories(ids: string[]): Promise<Inventory[]> {
    if (ids.length === 0) return [];
    return this.dataSource.getRepository(Inventory).findBy({ id: In(ids) });
  }

  /** The inventory stocks (not mobile stocks) of the products. */
  async inventoryStocks(productIds: string[]): Promise<Stock[]> {
    if (productIds.length === 0) return [];
    return this.dataSource.getRepository(Stock).find({
      where: { productId: In(productIds), inventoryId: Not(IsNull()) },
      order: { quantity: 'DESC', id: 'ASC' },
    });
  }

  findActive(
    id: string,
    relations: FindOptionsRelations<SaleOrder> = WITH_LINES,
  ): Promise<SaleOrder | null> {
    return this.orders.findOne({
      where: { id, isActive: true },
      relations: { ...WITH_LINES, ...relations },
    });
  }

  /** Inserts the order numbered `SO-<yyyymm>-<n>`, n counting this month's orders. */
  async create(
    values: Partial<SaleOrder>,
    lines: OrderLine[],
    now: Date,
  ): Promise<SaleOrder> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.dataSource.transaction(async (manager) => {
          const { start, end } = monthBounds(now);
          const count = await manager
            .createQueryBuilder(SaleOrder, 'order')
            .where('order.createdAt >= :start AND order.createdAt < :end', {
              start,
              end,
            })
            .getCount();
          return manager.save(
            manager.create(SaleOrder, {
              ...values,
              invoiceNumber: monthlyNumber('SO', now, count + attempt),
              products: this.items(manager, lines),
            }),
          );
        });
      } catch (error) {
        if (isNumberClash(error) && attempt < NUMBER_ATTEMPTS) continue;
        throw error;
      }
    }
  }

  /**
   * Applies the changes to a draft order (lines replaced when given). The total is
   * recomputed from the lines and shipping cost the order ends up with.
   */
  update(
    id: string,
    changes: Partial<SaleOrder>,
    lines: OrderLine[] | undefined,
  ): Promise<SaleOrder | 'not-draft' | null> {
    return this.dataSource.transaction(async (manager) => {
      const order = await this.lock(manager, id);
      if (!order) return null;
      if (order.status !== 'draft') return 'not-draft';
      if (lines) {
        await manager.delete(SaleOrderItem, { saleOrderId: id });
        await manager.save(
          this.items(manager, lines).map((item) =>
            Object.assign(item, { saleOrderId: id }),
          ),
        );
      }
      const stored = await manager.findBy(SaleOrderItem, { saleOrderId: id });
      const shippingCost = changes.shippingCost ?? order.shippingCost;
      await manager.update(
        SaleOrder,
        { id },
        {
          ...changes,
          totalAmount:
            stored.reduce((sum, line) => sum + (line.total ?? 0), 0) +
            shippingCost,
        },
      );
      return manager.findOneOrFail(SaleOrder, {
        where: { id },
        relations: WITH_LINES,
      });
    });
  }

  /** Moves the order from `from` to `to` with no stock movement, unless another request changed it first. */
  async transition(
    id: string,
    from: SaleOrderStatus,
    to: SaleOrderStatus,
  ): Promise<boolean> {
    const result = await this.orders.update(
      { id, status: from, isActive: true },
      { status: to },
    );
    return (result.affected ?? 0) > 0;
  }

  /** Soft delete of a draft; false if it is no longer a draft. */
  async deactivateDraft(id: string): Promise<boolean> {
    const result = await this.orders.update(
      { id, status: 'draft', isActive: true },
      { isActive: false },
    );
    return (result.affected ?? 0) > 0;
  }

  page(
    query: RawQuery,
    options: {
      status?: SaleOrderStatus;
      organizationIds?: string[];
      relations: string[];
    },
  ): Promise<Page<SaleOrder>> {
    return findPage(this.orders, query, {
      relations: options.relations,
      hidden: ['isActive'],
      scope: (qb, alias) => {
        qb.andWhere(`${alias}.isActive = true`);
        if (options.status) {
          qb.andWhere(`${alias}.status = :status`, { status: options.status });
        }
        if (options.organizationIds) {
          qb.andWhere(`${alias}.organizationId IN (:...organizationIds)`, {
            organizationIds: options.organizationIds.length
              ? options.organizationIds
              : [''],
          });
        }
      },
    });
  }

  /**
   * Moves an order in one of the `from` statuses to `to`, taking its stock out of the
   * inventories unless it is already out. All or nothing, with the order locked.
   */
  release(
    id: string,
    from: readonly SaleOrderStatus[],
    to: SaleOrderStatus,
    userId: string,
  ): Promise<StockResult> {
    return this.moving(id, from, to, async (manager, order) => {
      if ((await this.outstanding(manager, id)).length > 0) return false;
      await this.takeOut(manager, order, userId);
      return true;
    });
  }

  /**
   * Moves an order in one of the `from` statuses to `to`, putting back whatever of its
   * stock is out. All or nothing, with the order locked.
   */
  restore(
    id: string,
    from: readonly SaleOrderStatus[],
    to: SaleOrderStatus,
    userId: string,
  ): Promise<StockResult> {
    return this.moving(id, from, to, async (manager) => {
      const outstanding = await this.outstanding(manager, id);
      if (outstanding.length === 0) return false;
      await this.putBack(manager, id, outstanding, userId);
      return true;
    });
  }

  private async moving(
    id: string,
    from: readonly SaleOrderStatus[],
    to: SaleOrderStatus,
    move: (manager: EntityManager, order: SaleOrder) => Promise<boolean>,
  ): Promise<StockResult> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const order = await this.lock(manager, id);
        if (!order) throw new Refused({ reason: 'missing' });
        if (!from.includes(order.status)) {
          throw new Refused({ reason: 'status', status: order.status });
        }
        order.products = await manager.findBy(SaleOrderItem, {
          saleOrderId: id,
        });
        const moved = await move(manager, order);
        await manager.update(SaleOrder, { id }, { status: to });
        return {
          ok: true as const,
          moved,
          order: await manager.findOneOrFail(SaleOrder, {
            where: { id },
            relations: WITH_LINES,
          }),
        };
      });
    } catch (error) {
      if (error instanceof Refused) return { ok: false, ...error.refusal };
      throw error;
    }
  }

  /** Each stock the order's movements left short, with the units it is owed (positive). */
  private async outstanding(
    manager: EntityManager,
    id: string,
  ): Promise<{ stockId: string; units: number }[]> {
    const rows = await manager
      .createQueryBuilder(StockTransaction, 'movement')
      .select('movement.stockId', 'stockId')
      .addSelect('SUM(movement.quantity)', 'net')
      .where('movement.referenceType = :type AND movement.referenceId = :id', {
        type: REFERENCE_TYPE,
        id,
      })
      .groupBy('movement.stockId')
      .having('SUM(movement.quantity) < 0')
      .orderBy('movement.stockId', 'ASC')
      .getRawMany<{ stockId: string; net: string | number }>();
    return rows.map(({ stockId, net }) => ({ stockId, units: -Number(net) }));
  }

  /**
   * Removes each line's quantity from its inventory's stock, freeing that much inventory
   * capacity. A line without an inventory (legacy documents) takes from the inventory
   * holding the most of the product.
   */
  private async takeOut(
    manager: EntityManager,
    order: SaleOrder,
    userId: string,
  ): Promise<void> {
    const wanted = new Map<
      string,
      { productId: string; inventoryId: string; units: number }
    >();
    for (const line of byPosition(order.products)) {
      const inventoryId =
        line.inventoryId ?? (await this.richest(manager, line.productId));
      if (!inventoryId) {
        throw new Refused({
          reason: 'no-stock',
          productId: line.productId,
          inventoryId: null,
        });
      }
      const key = `${inventoryId}:${line.productId}`;
      const entry = wanted.get(key) ?? {
        productId: line.productId,
        inventoryId,
        units: 0,
      };
      entry.units += line.quantity;
      wanted.set(key, entry);
    }
    const groups = [...wanted.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, group]) => group);
    const inventories = await this.lockInventories(
      manager,
      groups.map(({ inventoryId }) => inventoryId),
    );
    for (const { productId, inventoryId, units } of groups) {
      const stock = await lockStockAt(manager, { productId, inventoryId });
      const inventory = inventories.get(inventoryId);
      if (!stock || !inventory) {
        throw new Refused({ reason: 'no-stock', productId, inventoryId });
      }
      if (stock.quantity < units) {
        throw new Refused({
          reason: 'insufficient',
          productId,
          available: stock.quantity,
          requested: units,
        });
      }
      await moveStock(manager, { productId, inventoryId }, -units, {
        type: 'sale',
        referenceId: order.id,
        referenceType: REFERENCE_TYPE,
        performedById: userId,
      });
      inventory.capacity += units;
    }
    await this.saveCapacities(manager, inventories);
  }

  /** Returns the owed units to the stocks they left, taking back inventory capacity. */
  private async putBack(
    manager: EntityManager,
    id: string,
    outstanding: { stockId: string; units: number }[],
    userId: string,
  ): Promise<void> {
    const stocks = new Map(
      (
        await manager.findBy(Stock, {
          id: In(outstanding.map(({ stockId }) => stockId)),
        })
      ).map((stock) => [stock.id, stock]),
    );
    const inventories = await this.lockInventories(
      manager,
      [...stocks.values()].flatMap(({ inventoryId }) =>
        inventoryId ? [inventoryId] : [],
      ),
    );
    for (const { stockId, units } of outstanding) {
      const stock = stocks.get(stockId) as Stock;
      const inventory = stock.inventoryId
        ? inventories.get(stock.inventoryId)
        : undefined;
      if (inventory) {
        if (units > inventory.capacity) {
          throw new Refused({
            reason: 'capacity',
            inventory,
            requested: units,
          });
        }
        inventory.capacity -= units;
      }
      await moveStock(
        manager,
        stock.inventoryId
          ? { productId: stock.productId, inventoryId: stock.inventoryId }
          : {
              productId: stock.productId,
              mobileStockId: stock.mobileStockId as string,
            },
        units,
        {
          type: 'return',
          referenceId: id,
          referenceType: REFERENCE_TYPE,
          performedById: userId,
        },
      );
    }
    await this.saveCapacities(manager, inventories);
  }

  /** The inventory holding the most of the product, if any holds it. */
  private async richest(
    manager: EntityManager,
    productId: string,
  ): Promise<string | null> {
    const stock = await manager.findOne(Stock, {
      where: { productId, inventoryId: Not(IsNull()) },
      order: { quantity: 'DESC', id: 'ASC' },
    });
    return stock?.inventoryId ?? null;
  }

  private async lockInventories(
    manager: EntityManager,
    ids: string[],
  ): Promise<Map<string, Inventory>> {
    const unique = [...new Set(ids)].sort();
    if (unique.length === 0) return new Map();
    const inventories = await manager.find(Inventory, {
      where: { id: In(unique) },
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    return new Map(inventories.map((inventory) => [inventory.id, inventory]));
  }

  private async saveCapacities(
    manager: EntityManager,
    inventories: Map<string, Inventory>,
  ): Promise<void> {
    for (const inventory of inventories.values()) {
      await manager.update(
        Inventory,
        { id: inventory.id },
        { capacity: inventory.capacity },
      );
    }
  }

  private lock(manager: EntityManager, id: string) {
    return manager.findOne(SaleOrder, {
      where: { id, isActive: true },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private items(manager: EntityManager, lines: OrderLine[]) {
    return lines.map((line, position) =>
      manager.create(SaleOrderItem, { ...line, position }),
    );
  }
}
