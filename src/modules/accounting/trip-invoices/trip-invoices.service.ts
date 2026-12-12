import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { JournalPoster } from '../journal-entries/journal-poster.js';
import { toTripInvoiceResponse } from './trip-invoice.response.js';
import { TripInvoicesRepository } from './trip-invoices.repository.js';

/** Invoices for the sale orders representatives made on trips. */
@Injectable()
export class TripInvoicesService {
  constructor(
    private readonly invoices: TripInvoicesRepository,
    private readonly journal: JournalPoster,
  ) {}

  /** Writes the legacy draft `sales` entry (revenue against cash/bank) once invoiced. */
  async create(saleOrderId: string) {
    const result = await this.invoices.create(saleOrderId);
    if (!result.ok) {
      throw result.reason === 'missing'
        ? new ApiError('🛑 Sale order not found', HttpStatus.NOT_FOUND)
        : new ApiError(
            '🛑 Invoice already exists for this sale order',
            HttpStatus.BAD_REQUEST,
          );
    }
    const { order, invoice } = result;
    const total = order.total ?? 0;
    await this.journal.post('sales', [
      {
        account: 'sales-revenue',
        description: `Income from sale order #${order.orderNumber}`,
        debit: 0,
        credit: total,
      },
      {
        account: 'cash/bank',
        description: `Receivable from customer for order #${order.orderNumber}`,
        debit: total,
        credit: 0,
      },
    ]);
    return toTripInvoiceResponse(invoice);
  }

  async list(query: RawQuery) {
    const page = await this.invoices.page(query);
    return {
      data: pickFields(page.data.map(toTripInvoiceResponse), query.fields),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }
}
