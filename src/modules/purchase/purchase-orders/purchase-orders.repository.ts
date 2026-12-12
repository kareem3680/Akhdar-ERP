import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  type EntityManager,
  type FindOptionsRelations,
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
import { Inventory } from '../../inventory/inventories/inventory.entity.js';
import { moveStock } from '../../inventory/stocks/stock-movements.js';
import type { Stock } from '../../inventory/stocks/stock.entity.js';
import { Supplier } from '../../inventory/suppliers/supplier.entity.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { UserOrganization } from '../../organization/organizations/user-organization.entity.js';
import { Product } from '../../product/products/product.entity.js';
import { PurchaseOrderItem } from './purchase-order-item.entity.js';
import {
  PurchaseOrder,
  type PurchaseOrderStatus,
} from './purchase-order.entity.js';

export type OrderLine = Pick<
  PurchaseOrderItem,
  | 'productId'
  | 'name'
  | 'quantity'
  | 'wholesalePrice'
  | 'retailPrice'
  | 'discount'
  | 'total'
  | 'inventoryId'
>;

/**
 * Units received against a line, by its position in the order, into the line's
 * inventory unless another one is named.
 */
export interface Receipt {
  position: number;
  units: number;
  inventoryId?: string;
}

export type ReceiveRefusal =
  | { reason: 'missing' }
  | { reason: 'status'; status: PurchaseOrderStatus }
  | {
      reason: 'negative' | 'exceeds';
      line: PurchaseOrderItem;
      units: number;
    }
  | { reason: 'inventory'; line: PurchaseOrderItem; inventoryId: string | null }
  | {
      reason: 'capacity';
      inventory: Inventory;
      requested: number;
    };

export type ReceiveResult =
  | {
      ok: true;
      order: PurchaseOrder;
      received: { line: PurchaseOrderItem; units: number }[];
      stocks: Stock[];
    }
  | ({ ok: false } & ReceiveRefusal);

class Refused extends Error {
  constructor(readonly refusal: ReceiveRefusal) {
    super(refusal.reason);
  }
}

const NUMBER_ATTEMPTS = 3;

const isNumberClash = (error: unknown) =>
  isUniqueViolation(error) &&
  error instanceof QueryFailedError &&
  (error.driverError as { constraint?: unknown }).constraint ===
    'uq_purchase_orders_invoice_number';

/** Units still to receive on a line (legacy documents may lack `remainingQuantity`). */
export const remainingOf = (line: PurchaseOrderItem): number =>
  line.remainingQuantity ?? line.quantity - line.deliveredQuantity;

export const byPosition = (lines: PurchaseOrderItem[] | undefined) =>
  [...(lines ?? [])].sort((a, b) => a.position - b.position);

/** Every read: the order's lines in order, with the given relations. */
const WITH_LINES = { products: true } as const;

@Injectable()
export class PurchaseOrdersRepository {
  constructor(
    @InjectRepository(PurchaseOrder)
    private readonly orders: Repository<PurchaseOrder>,
    @InjectRepository(UserOrganization)
    private readonly members: Repository<UserOrganization>,
    private readonly dataSource: DataSource,
  ) {}

  async organizationIdsOf(userId: string): Promise<string[]> {
    const links = await this.members.findBy({ userId });
    return links.map(({ organizationId }) => organizationId);
  }

  supplierExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(Supplier).existsBy({ id });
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

  findActive(
    id: string,
    relations: FindOptionsRelations<PurchaseOrder> = WITH_LINES,
  ): Promise<PurchaseOrder | null> {
    return this.orders.findOne({
      where: { id, isActive: true },
      relations: { ...WITH_LINES, ...relations },
    });
  }

  /** Inserts the order numbered `PO-<yyyymm>-<n>`, n counting this month's orders. */
  async create(
    values: Partial<PurchaseOrder>,
    lines: OrderLine[],
    now: Date,
  ): Promise<PurchaseOrder> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.dataSource.transaction(async (manager) => {
          const start = new Date(now.getFullYear(), now.getMonth(), 1);
          const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
          const count = await manager
            .createQueryBuilder(PurchaseOrder, 'order')
            .where('order.createdAt >= :start AND order.createdAt < :end', {
              start,
              end,
            })
            .getCount();
          const month = String(now.getMonth() + 1).padStart(2, '0');
          return manager.save(
            manager.create(PurchaseOrder, {
              ...values,
              invoiceNumber: `PO-${now.getFullYear()}${month}-${String(count + attempt).padStart(4, '0')}`,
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

  /** Applies the changes to a draft order (lines replaced when given); false if it is no longer a draft. */
  update(
    id: string,
    changes: Partial<PurchaseOrder>,
    lines: OrderLine[] | undefined,
  ): Promise<PurchaseOrder | 'not-draft' | null> {
    return this.dataSource.transaction(async (manager) => {
      const order = await this.lock(manager, id);
      if (!order) return null;
      if (order.status !== 'draft') return 'not-draft';
      if (lines) {
        await manager.delete(PurchaseOrderItem, { purchaseOrderId: id });
        await manager.save(
          this.items(manager, lines).map((item) =>
            Object.assign(item, { purchaseOrderId: id }),
          ),
        );
      }
      if (Object.keys(changes).length > 0) {
        await manager.update(PurchaseOrder, { id }, changes);
      }
      return manager.findOneOrFail(PurchaseOrder, {
        where: { id },
        relations: WITH_LINES,
      });
    });
  }

  /** Moves the order from `from` to `to`, unless another request changed it first. */
  async transition(
    id: string,
    from: PurchaseOrderStatus,
    to: PurchaseOrderStatus,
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
      status?: PurchaseOrderStatus;
      organizationIds?: string[];
      relations: string[];
    },
  ): Promise<Page<PurchaseOrder>> {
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
   * Receives units against the order's lines: each line's delivered and remaining
   * quantities move, the units join the line's inventory stock (taking up its capacity),
   * and the order is `delivered` once nothing remains. All or nothing, with the order,
   * the inventories and the stocks locked.
   */
  async receive(
    id: string,
    receipts: Receipt[],
    userId: string,
    allowed: readonly PurchaseOrderStatus[],
  ): Promise<ReceiveResult> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const order = await this.lock(manager, id);
        if (!order) throw new Refused({ reason: 'missing' });
        if (!allowed.includes(order.status)) {
          throw new Refused({ reason: 'status', status: order.status });
        }
        const lines = byPosition(
          await manager.findBy(PurchaseOrderItem, { purchaseOrderId: id }),
        );
        const received = receipts
          .filter(({ units }) => units !== 0)
          .map((receipt) => {
            const line = lines[receipt.position] as PurchaseOrderItem;
            return {
              line,
              units: receipt.units,
              inventoryId: receipt.inventoryId ?? line.inventoryId,
            };
          });
        const pending = new Map<PurchaseOrderItem, number>();
        for (const { line, units, inventoryId } of received) {
          if (units < 0) throw new Refused({ reason: 'negative', line, units });
          const total = (pending.get(line) ?? 0) + units;
          if (total > remainingOf(line)) {
            throw new Refused({ reason: 'exceeds', line, units: total });
          }
          pending.set(line, total);
          if (!inventoryId) {
            throw new Refused({ reason: 'inventory', line, inventoryId });
          }
        }

        const inventoryIds = [
          ...new Set(received.map(({ inventoryId }) => inventoryId as string)),
        ].sort();
        const inventories = new Map(
          (
            await manager.find(Inventory, {
              where: { id: In(inventoryIds) },
              order: { id: 'ASC' },
              lock: { mode: 'pessimistic_write' },
            })
          ).map((inventory) => [inventory.id, inventory]),
        );

        const stocks: Stock[] = [];
        for (const { line, units, inventoryId } of received) {
          const inventory = inventories.get(inventoryId as string);
          if (!inventory) {
            throw new Refused({
              reason: 'inventory',
              line,
              inventoryId: inventoryId ?? null,
            });
          }
          if (units > inventory.capacity) {
            throw new Refused({
              reason: 'capacity',
              inventory,
              requested: units,
            });
          }
          inventory.capacity -= units;
          stocks.push(
            await moveStock(
              manager,
              { productId: line.productId, inventoryId: inventory.id },
              units,
              {
                type: 'purchase',
                referenceId: id,
                referenceType: 'PurchaseOrder',
                performedById: userId,
              },
            ),
          );
          line.remainingQuantity = remainingOf(line) - units;
          line.deliveredQuantity += units;
          await manager.update(
            PurchaseOrderItem,
            { id: line.id },
            {
              deliveredQuantity: line.deliveredQuantity,
              remainingQuantity: line.remainingQuantity,
            },
          );
        }
        for (const inventory of inventories.values()) {
          await manager.update(
            Inventory,
            { id: inventory.id },
            { capacity: inventory.capacity },
          );
        }
        if (lines.every((line) => remainingOf(line) === 0)) {
          await manager.update(PurchaseOrder, { id }, { status: 'delivered' });
        }
        return {
          ok: true as const,
          received: received.map(({ line, units }) => ({ line, units })),
          stocks,
          order: await manager.findOneOrFail(PurchaseOrder, {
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

  private lock(manager: EntityManager, id: string) {
    return manager.findOne(PurchaseOrder, {
      where: { id, isActive: true },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private items(manager: EntityManager, lines: OrderLine[]) {
    return lines.map((line, position) =>
      manager.create(PurchaseOrderItem, {
        ...line,
        position,
        deliveredQuantity: 0,
        remainingQuantity: line.quantity,
      }),
    );
  }
}
