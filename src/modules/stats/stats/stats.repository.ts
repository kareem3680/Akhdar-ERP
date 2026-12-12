import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, In, Repository } from 'typeorm';
import { Account } from '../../accounting/accounts/account.entity.js';
import { JournalEntryLine } from '../../accounting/journal-entries/journal-entry-line.entity.js';
import { Payroll } from '../../accounting/payrolls/payroll.entity.js';
import { User } from '../../identity/users/user.entity.js';
import { Product } from '../../product/products/product.entity.js';
import { PurchaseInvoicePayment } from '../../purchase/purchase-invoice-payments/purchase-invoice-payment.entity.js';
import { SaleInvoice } from '../../sales/sale-invoices/sale-invoice.entity.js';
import { SaleOrderItem } from '../../sales/sale-orders/sale-order-item.entity.js';
import { SaleOrder } from '../../sales/sale-orders/sale-order.entity.js';
import { StatsSnapshot } from './stats-snapshot.entity.js';

export type SnapshotValues = Omit<
  StatsSnapshot,
  'id' | 'calculatedAt' | 'createdAt' | 'updatedAt'
>;

/** A count of rows created before, and since, a moment. */
export interface Growth {
  recent: number;
  older: number;
}

const toNumber = (value: string | null | undefined) => Number(value ?? 0);

@Injectable()
export class StatsRepository {
  constructor(
    @InjectRepository(StatsSnapshot)
    private readonly snapshots: Repository<StatsSnapshot>,
    private readonly dataSource: DataSource,
  ) {}

  /** Debit and credit summed per account over every journal entry line. */
  async lineTotals(
    accountIds: string[],
  ): Promise<Map<string, { debit: number; credit: number }>> {
    const rows = await this.dataSource
      .getRepository(JournalEntryLine)
      .createQueryBuilder('line')
      .select('line.accountId', 'accountId')
      .addSelect('COALESCE(SUM(line.debit), 0)', 'debit')
      .addSelect('COALESCE(SUM(line.credit), 0)', 'credit')
      .where({ accountId: In(accountIds) })
      .groupBy('line.accountId')
      .getRawMany<{ accountId: string; debit: string; credit: string }>();
    return new Map(
      rows.map((row) => [
        row.accountId,
        { debit: toNumber(row.debit), credit: toNumber(row.credit) },
      ]),
    );
  }

  async accountAmount(id: string): Promise<number | null> {
    const account = await this.dataSource
      .getRepository(Account)
      .findOneBy({ id });
    return account ? account.amount : null;
  }

  async unpaidInvoicesTotal(): Promise<number> {
    const row = await this.dataSource
      .getRepository(SaleInvoice)
      .createQueryBuilder('invoice')
      .select('COALESCE(SUM(invoice.totalPayment), 0)', 'total')
      .where({ paymentStatus: 'unpaid' })
      .getRawOne<{ total: string }>();
    return toNumber(row?.total);
  }

  /** The remaining amount of each purchase invoice's latest payment, summed. */
  async purchaseRemainingTotal(): Promise<number> {
    const latest = await this.dataSource
      .getRepository(PurchaseInvoicePayment)
      .createQueryBuilder('payment')
      .select('payment.remainingAmount', 'remaining')
      .distinctOn(['payment.invoiceId'])
      .orderBy('payment.invoiceId')
      .addOrderBy('payment.createdAt', 'DESC')
      .addOrderBy('payment.id', 'DESC')
      .getRawMany<{ remaining: string }>();
    return latest.reduce((sum, row) => sum + toNumber(row.remaining), 0);
  }

  async payrollTotal(statuses: Payroll['status'][]): Promise<number> {
    const row = await this.dataSource
      .getRepository(Payroll)
      .createQueryBuilder('payroll')
      .select('COALESCE(SUM(payroll.total), 0)', 'total')
      .where({ status: In(statuses) })
      .getRawOne<{ total: string }>();
    return toNumber(row?.total);
  }

  /** The sale orders' item totals summed, for the orders created in the range when given. */
  async saleItemsTotal(range?: { from: Date; to: Date }): Promise<number> {
    const query = this.dataSource
      .getRepository(SaleOrderItem)
      .createQueryBuilder('item')
      .select('COALESCE(SUM(item.total), 0)', 'total');
    if (range) {
      query
        .innerJoin('item.saleOrder', 'order')
        .where('order.createdAt >= :from AND order.createdAt < :to', range);
    }
    const row = await query.getRawOne<{ total: string }>();
    return toNumber(row?.total);
  }

  saleOrderCount(): Promise<number> {
    return this.dataSource.getRepository(SaleOrder).count();
  }

  async wholesalePriceTotal(): Promise<number> {
    const row = await this.dataSource
      .getRepository(Product)
      .createQueryBuilder('product')
      .select('COALESCE(SUM(product.wholesalePrice), 0)', 'total')
      .getRawOne<{ total: string }>();
    return toNumber(row?.total);
  }

  productCount(): Promise<number> {
    return this.dataSource.getRepository(Product).count();
  }

  userCount(): Promise<number> {
    return this.dataSource.getRepository(User).count();
  }

  async growth(
    entity: typeof User | typeof Product,
    since: Date,
  ): Promise<Growth> {
    const repository = this.dataSource.getRepository<User | Product>(entity);
    const [recent, older] = await Promise.all([
      repository
        .createQueryBuilder('row')
        .where('row.createdAt >= :since', { since })
        .getCount(),
      repository
        .createQueryBuilder('row')
        .where('row.createdAt < :since', { since })
        .getCount(),
    ]);
    return { recent, older };
  }

  /** The latest value of a timestamp column, or null when there are no rows. */
  async latest(
    entity:
      typeof SaleOrder | typeof Product | typeof User | typeof SaleInvoice,
    column: 'createdAt' | 'updatedAt',
    where?: Partial<Pick<SaleInvoice, 'paymentStatus'>>,
  ): Promise<Date | null> {
    const query = this.dataSource
      .getRepository<SaleOrder | Product | User | SaleInvoice>(entity)
      .createQueryBuilder('row')
      .select(`MAX(row.${column})`, 'latest');
    if (where) query.where(where);
    const row = await query.getRawOne<{ latest: Date | null }>();
    return row?.latest ? new Date(row.latest) : null;
  }

  save(values: SnapshotValues): Promise<StatsSnapshot> {
    return this.snapshots.save(this.snapshots.create(values));
  }

  history(from?: Date, to?: Date): Promise<StatsSnapshot[]> {
    return this.snapshots.find({
      where: from && to ? { calculatedAt: Between(from, to) } : {},
      order: { calculatedAt: 'DESC', id: 'DESC' },
    });
  }
}
