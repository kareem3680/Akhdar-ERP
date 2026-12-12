import { compact } from '../../../common/utils/compact.js';
import type { SaleInvoice } from './sale-invoice.entity.js';

/** Legacy virtual `status`, derived from the payment status. */
const statusOf = (invoice: SaleInvoice) =>
  invoice.paymentStatus === 'paid'
    ? 'completed'
    : invoice.paymentStatus === 'partial'
      ? 'in-progress'
      : 'pending';

/**
 * The legacy `sanitizeSaleInvoice` shape. References show what the read populated.
 * `paymentHistory` stays empty: legacy wrote payments to a history its schema did not
 * have, so none was ever stored.
 */
export function toSaleInvoiceResponse(invoice: SaleInvoice) {
  return compact({
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    saleOrderId: invoice.saleOrder
      ? compact({
          _id: invoice.saleOrder.id,
          status: invoice.saleOrder.status,
          createdAt: invoice.saleOrder.createdAt,
        })
      : invoice.saleOrderId,
    customer: compact({
      id: invoice.customerId,
      name: invoice.customer?.name,
      email: invoice.customer?.email,
      phone: invoice.customer?.phone,
    }),
    organization: compact({
      id: invoice.organizationId,
      tradeName: invoice.organization?.tradeName,
      email: invoice.organization?.email,
    }),
    products: [...(invoice.products ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((line) =>
        compact({
          product: compact({
            id: line.productId,
            name: line.product?.name,
            code: line.product?.code ?? line.code,
          }),
          quantity: line.quantity,
          wholesalePrice: line.wholesalePrice,
          retailPrice: line.retailPrice,
          discount: line.discount,
          tax: line.tax,
          total: line.total,
          inventory: line.inventoryId,
        }),
      ),
    paymentStatus: invoice.paymentStatus,
    status: statusOf(invoice),
    notes: invoice.notes,
    totalPayment: invoice.totalPayment,
    amountPaid: invoice.amountPaid,
    amountDue: invoice.amountDue,
    dueDate: invoice.dueDate,
    createdBy: compact({
      id: invoice.createdById,
      name: invoice.createdBy?.name,
      email: invoice.createdBy?.email,
    }),
    paymentHistory: [],
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  });
}
