import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { SaleOrderInTrip } from '../../sales/sale-orders-in-trip/sale-order-in-trip.entity.js';
import { TripInvoice } from './trip-invoice.entity.js';

export type InvoiceResult =
  | { ok: true; invoice: TripInvoice; order: SaleOrderInTrip }
  | { ok: false; reason: 'missing' | 'invoiced' };

@Injectable()
export class TripInvoicesRepository {
  constructor(
    @InjectRepository(TripInvoice)
    private readonly invoices: Repository<TripInvoice>,
    private readonly dataSource: DataSource,
  ) {}

  /** Invoices the sale order once: the order stays locked while it is checked and invoiced. */
  create(saleOrderId: string): Promise<InvoiceResult> {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(SaleOrderInTrip, {
        where: { id: saleOrderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) return { ok: false, reason: 'missing' };
      if (await manager.existsBy(TripInvoice, { saleOrderId })) {
        return { ok: false, reason: 'invoiced' };
      }
      const invoice = await manager.save(
        manager.create(TripInvoice, { saleOrderId }),
      );
      return { ok: true, invoice, order };
    });
  }

  page(query: RawQuery): Promise<Page<TripInvoice>> {
    return findPage(this.invoices, query, { relations: ['saleOrder'] });
  }
}
