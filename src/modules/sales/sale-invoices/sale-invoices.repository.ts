import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  type EntityManager,
  type FindOptionsRelations,
  QueryFailedError,
  Repository,
} from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import { SaleOrderItem } from '../sale-orders/sale-order-item.entity.js';
import {
  SaleOrder,
  type SaleOrderStatus,
} from '../sale-orders/sale-order.entity.js';
import { byPosition } from '../sale-orders/sale-orders.repository.js';
import { SaleInvoiceItem } from './sale-invoice-item.entity.js';
import { SaleInvoice } from './sale-invoice.entity.js';

/** Differences below this are binary rounding, not money owed. */
export const FLOAT_TOLERANCE = 1e-6;

export type InvoiceRefusal =
  | { reason: 'order-missing' }
  | { reason: 'invoiced' }
  | { reason: 'status'; status: SaleOrderStatus }
  | { reason: 'missing' }
  | { reason: 'paid' }
  | { reason: 'exceeds' };

export type InvoiceResult =
  { ok: true; invoice: SaleInvoice } | ({ ok: false } & InvoiceRefusal);

class Refused extends Error {
  constructor(readonly refusal: InvoiceRefusal) {
    super(refusal.reason);
  }
}

const NUMBER_ATTEMPTS = 3;

const isNumberClash = (error: unknown) =>
  isUniqueViolation(error) &&
  error instanceof QueryFailedError &&
  (error.driverError as { constraint?: unknown }).constraint ===
    'uq_sale_invoices_invoice_number';

const outcome = async (
  work: () => Promise<SaleInvoice>,
): Promise<InvoiceResult> => {
  try {
    return { ok: true, invoice: await work() };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, ...error.refusal };
    throw error;
  }
};

@Injectable()
export class SaleInvoicesRepository {
  constructor(
    @InjectRepository(SaleInvoice)
    private readonly invoices: Repository<SaleInvoice>,
    private readonly dataSource: DataSource,
  ) {}

  findActive(
    id: string,
    relations: FindOptionsRelations<SaleInvoice> = {},
  ): Promise<SaleInvoice | null> {
    return this.invoices.findOne({
      where: { id, isActive: true },
      relations: { products: true, ...relations },
    });
  }

  activeExistsForOrder(saleOrderId: string): Promise<boolean> {
    return this.invoices.existsBy({ saleOrderId, isActive: true });
  }

  /**
   * Invoices the order (locked) for what it totals, numbered as the order unless that
   * number is taken (by a deleted invoice), then `INV-<year>-<n>`; the order becomes
   * `invoiced`.
   */
  async create(
    saleOrderId: string,
    values: Pick<SaleInvoice, 'notes' | 'dueDate' | 'createdById'>,
    refused: readonly SaleOrderStatus[],
  ): Promise<InvoiceResult> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await outcome(() =>
          this.dataSource.transaction(async (manager) => {
            const order = await manager.findOne(SaleOrder, {
              where: { id: saleOrderId, isActive: true },
              lock: { mode: 'pessimistic_write' },
            });
            if (!order) throw new Refused({ reason: 'order-missing' });
            if (
              await manager.existsBy(SaleInvoice, {
                saleOrderId,
                isActive: true,
              })
            ) {
              throw new Refused({ reason: 'invoiced' });
            }
            if (refused.includes(order.status)) {
              throw new Refused({ reason: 'status', status: order.status });
            }
            const lines = byPosition(
              await manager.findBy(SaleOrderItem, { saleOrderId }),
            );
            const products = lines.map((line, position) =>
              manager.create(SaleInvoiceItem, {
                position,
                productId: line.productId,
                code: line.code,
                quantity: line.quantity,
                wholesalePrice: line.wholesalePrice,
                retailPrice: line.retailPrice,
                discount: line.discount,
                tax: line.tax,
                total: line.total ?? 0,
                inventoryId: line.inventoryId,
              }),
            );
            const totalPayment =
              products.reduce((sum, item) => sum + item.total, 0) +
              order.shippingCost;
            const invoice = await manager.save(
              manager.create(SaleInvoice, {
                ...values,
                invoiceNumber: await this.number(manager, order, attempt),
                saleOrderId,
                customerId: order.customerId,
                organizationId: order.organizationId,
                products,
                totalPayment,
                amountPaid: 0,
                amountDue: totalPayment,
                paymentStatus: 'unpaid',
              }),
            );
            await manager.update(
              SaleOrder,
              { id: saleOrderId },
              { status: 'invoiced' },
            );
            return invoice;
          }),
        );
      } catch (error) {
        if (isNumberClash(error) && attempt < NUMBER_ATTEMPTS) continue;
        throw error;
      }
    }
  }

  async update(id: string, changes: Partial<SaleInvoice>): Promise<void> {
    if (Object.keys(changes).length > 0) {
      await this.invoices.update({ id, isActive: true }, changes);
    }
  }

  /** Soft deletes an unpaid or partly paid invoice and puts its order back to `pending`. */
  delete(id: string): Promise<InvoiceResult> {
    return outcome(() =>
      this.dataSource.transaction(async (manager) => {
        const invoice = await this.lock(manager, id);
        if (invoice.paymentStatus === 'paid' && invoice.amountPaid > 0) {
          throw new Refused({ reason: 'paid' });
        }
        await manager.update(SaleInvoice, { id }, { isActive: false });
        await manager.update(
          SaleOrder,
          { id: invoice.saleOrderId },
          { status: 'pending' },
        );
        return invoice;
      }),
    );
  }

  /** Records a payment against what is still due, with the invoice locked. */
  pay(id: string, amount: number): Promise<InvoiceResult> {
    return outcome(() =>
      this.dataSource.transaction(async (manager) => {
        const invoice = await this.lock(manager, id);
        const due = invoice.totalPayment - invoice.amountPaid;
        if (amount > due + FLOAT_TOLERANCE) {
          throw new Refused({ reason: 'exceeds' });
        }
        const amountPaid = invoice.amountPaid + amount;
        const amountDue = Math.max(0, invoice.totalPayment - amountPaid);
        await manager.update(
          SaleInvoice,
          { id },
          {
            amountPaid,
            amountDue,
            paymentStatus: amountDue <= FLOAT_TOLERANCE ? 'paid' : 'partial',
          },
        );
        return manager.findOneOrFail(SaleInvoice, {
          where: { id },
          relations: { products: true },
        });
      }),
    );
  }

  page(
    query: RawQuery,
    organizationIds: string[] | null,
  ): Promise<Page<SaleInvoice>> {
    const { customer, ...rest } = query;
    return findPage(this.invoices, rest, {
      relations: [
        'customer',
        'organization',
        'saleOrder',
        'products',
        'products.product',
        'createdBy',
      ],
      hidden: ['isActive'],
      scope: (qb, alias) => {
        qb.andWhere(`${alias}.isActive = true`);
        if (typeof customer === 'string') {
          qb.andWhere(`${alias}.customerId = :customer`, { customer });
        }
        if (organizationIds) {
          qb.andWhere(`${alias}.organizationId IN (:...organizationIds)`, {
            organizationIds: organizationIds.length ? organizationIds : [''],
          });
        }
      },
    });
  }

  private async lock(manager: EntityManager, id: string) {
    const invoice = await manager.findOne(SaleInvoice, {
      where: { id, isActive: true },
      lock: { mode: 'pessimistic_write' },
    });
    if (!invoice) throw new Refused({ reason: 'missing' });
    return invoice;
  }

  private async number(
    manager: EntityManager,
    order: SaleOrder,
    attempt: number,
  ): Promise<string> {
    if (
      order.invoiceNumber &&
      !(await manager.existsBy(SaleInvoice, {
        invoiceNumber: order.invoiceNumber,
      }))
    ) {
      return order.invoiceNumber;
    }
    const year = new Date().getFullYear();
    const count = await manager
      .createQueryBuilder(SaleInvoice, 'invoice')
      .where('invoice.createdAt >= :start AND invoice.createdAt < :end', {
        start: new Date(year, 0, 1),
        end: new Date(year + 1, 0, 1),
      })
      .getCount();
    return `INV-${year}-${String(count + attempt).padStart(5, '0')}`;
  }
}
