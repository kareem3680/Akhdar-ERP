import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { PurchaseInvoice } from '../purchase-invoices/purchase-invoice.entity.js';
import { PurchaseInvoicePayment } from './purchase-invoice-payment.entity.js';

/** Paying the balance as displayed must not fail on binary floating-point leftovers. */
const FLOAT_TOLERANCE = 1e-6;

export type PaymentWrite =
  | { ok: true; payment: PurchaseInvoicePayment; invoice: PurchaseInvoice }
  | { ok: false; reason: 'missing' | 'exceeds' };

@Injectable()
export class PurchaseInvoicePaymentsRepository {
  constructor(
    @InjectRepository(PurchaseInvoicePayment)
    private readonly payments: Repository<PurchaseInvoicePayment>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Records a payment against the balance the invoice's latest payment left (its total
   * before the first one), and marks the invoice paid once less than one unit remains,
   * partial otherwise. The invoice row is locked, so concurrent payments queue.
   */
  pay(
    invoiceId: string,
    values: Pick<PurchaseInvoicePayment, 'amount' | 'paymentMethod' | 'notes'>,
  ): Promise<PaymentWrite> {
    return this.dataSource.transaction(async (manager) => {
      const invoice = await manager.findOne(PurchaseInvoice, {
        where: { id: invoiceId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!invoice) return { ok: false, reason: 'missing' };
      const last = await manager.findOne(PurchaseInvoicePayment, {
        where: { invoiceId, supplierId: invoice.supplierId },
        order: { createdAt: 'DESC', id: 'DESC' },
      });
      const balance =
        (last ? last.remainingAmount : invoice.totalPayment) - values.amount;
      if (balance < -FLOAT_TOLERANCE) return { ok: false, reason: 'exceeds' };
      const remainingAmount = Math.max(0, balance);
      const payment = await manager.save(
        manager.create(PurchaseInvoicePayment, {
          ...values,
          supplierId: invoice.supplierId,
          invoiceId,
          remainingAmount,
        }),
      );
      invoice.paymentStatus =
        Math.floor(remainingAmount) === 0 ? 'paid' : 'partial';
      await manager.update(
        PurchaseInvoice,
        { id: invoiceId },
        { paymentStatus: invoice.paymentStatus },
      );
      return { ok: true, payment, invoice };
    });
  }

  page(
    invoiceId: string,
    query: RawQuery,
  ): Promise<Page<PurchaseInvoicePayment>> {
    return findPage(this.payments, query, {
      scope: (qb, alias) =>
        qb.andWhere(`${alias}.invoiceId = :invoiceId`, { invoiceId }),
    });
  }

  ofInvoice(invoiceId: string): Promise<PurchaseInvoicePayment[]> {
    return this.payments.find({
      where: { invoiceId },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }
}
