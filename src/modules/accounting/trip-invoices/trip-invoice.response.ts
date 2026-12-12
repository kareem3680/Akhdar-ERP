import type { TripInvoice } from './trip-invoice.entity.js';

/**
 * The legacy `sanitizeTripInvoice` shape. Its collection kept no timestamps. The list
 * populates the sale order with the fields legacy selected (D22).
 */
export function toTripInvoiceResponse(invoice: TripInvoice) {
  const order = invoice.saleOrder;
  return {
    id: invoice.id,
    saleOrderId: order
      ? {
          _id: order.id,
          orderNumber: order.orderNumber,
          total: order.total,
          orderDate: order.orderDate,
        }
      : invoice.saleOrderId,
  };
}
