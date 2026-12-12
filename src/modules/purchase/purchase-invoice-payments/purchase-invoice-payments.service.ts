import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { JournalPoster } from '../../accounting/journal-entries/journal-poster.js';
import type { User } from '../../identity/users/user.entity.js';
import { PurchaseInvoicesService } from '../purchase-invoices/purchase-invoices.service.js';
import type { CreatePurchasePaymentDto } from './create-purchase-payment.dto.js';
import { toPurchasePaymentDocument } from './purchase-invoice-payment.response.js';
import { PurchaseInvoicePaymentsRepository } from './purchase-invoice-payments.repository.js';

@Injectable()
export class PurchaseInvoicePaymentsService {
  constructor(
    private readonly payments: PurchaseInvoicePaymentsRepository,
    private readonly invoices: PurchaseInvoicesService,
    private readonly journal: JournalPoster,
  ) {}

  async pay(invoiceId: string, dto: CreatePurchasePaymentDto, user: User) {
    await this.invoices.find(invoiceId, user);
    const result = await this.payments.pay(invoiceId, {
      amount: dto.amount,
      paymentMethod: dto.paymentMethod ?? 'cash',
      notes: dto.notes || '',
    });
    if (!result.ok) {
      throw result.reason === 'missing'
        ? new ApiError(
            `🛑 No invoice found with ID: ${invoiceId}`,
            HttpStatus.NOT_FOUND,
          )
        : new ApiError(
            '🛑 Payment amount exceeds remaining balance',
            HttpStatus.BAD_REQUEST,
          );
    }
    await this.journal.post('invoice/payment', [
      {
        account: 'supplier (AP)',
        description: `Paying ${dto.amount} of purchase invoice to supplier`,
        debit: dto.amount,
        credit: 0,
      },
      {
        account: 'cash/bank',
        description: `Cash/Bank paid ${dto.amount} for purchase invoice`,
        debit: 0,
        credit: dto.amount,
      },
    ]);
    return toPurchasePaymentDocument(result.payment);
  }

  async list(invoiceId: string, query: RawQuery, user: User) {
    const invoice = await this.invoices.find(invoiceId, user, {
      supplier: true,
    });
    const page = await this.payments.page(invoiceId, query);
    return {
      data: pickFields(
        page.data.map((payment) => toPurchasePaymentDocument(payment, invoice)),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async stats(invoiceId: string, user: User) {
    const invoice = await this.invoices.find(invoiceId, user);
    const payments = await this.payments.ofInvoice(invoiceId);
    const totalPaid = payments.reduce(
      (sum, payment) => sum + payment.amount,
      0,
    );
    const last = payments.at(-1);
    return {
      totalAmount: invoice.totalPayment,
      totalPaid,
      remainingBalance: invoice.totalPayment - totalPaid,
      paymentCount: payments.length,
      paymentStatus: invoice.paymentStatus,
      lastPaymentDate: last ? last.createdAt : null,
      lastPaymentAmount: last ? last.amount : null,
    };
  }
}
