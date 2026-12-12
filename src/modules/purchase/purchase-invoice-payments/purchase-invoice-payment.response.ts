import type { PurchaseInvoice } from '../purchase-invoices/purchase-invoice.entity.js';
import type { PurchaseInvoicePayment } from './purchase-invoice-payment.entity.js';

/**
 * The payment as legacy sent it, the raw document (D22). With `invoice` (the list), the
 * supplier and the invoice are the legacy populated objects.
 */
export function toPurchasePaymentDocument(
  payment: PurchaseInvoicePayment,
  invoice?: PurchaseInvoice,
) {
  const supplier = invoice?.supplier;
  return {
    _id: payment.id,
    supplier: invoice
      ? supplier
        ? {
            _id: supplier.id,
            name: supplier.name,
            email: supplier.email,
            phone: supplier.phone,
          }
        : null
      : payment.supplierId,
    invoice: invoice
      ? {
          _id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          totalPayment: invoice.totalPayment,
          paymentStatus: invoice.paymentStatus,
          supplier: supplier ? { _id: supplier.id, name: supplier.name } : null,
        }
      : payment.invoiceId,
    amount: payment.amount,
    remainingAmount: payment.remainingAmount,
    paymentMethod: payment.paymentMethod,
    paymentDate: payment.paymentDate,
    notes: payment.notes,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}
