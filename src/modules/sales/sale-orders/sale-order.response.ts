import { compact } from '../../../common/utils/compact.js';
import type { SaleOrder } from './sale-order.entity.js';
import { byPosition } from './sale-orders.repository.js';

/**
 * The legacy `sanitizeSaleOrder` shape. References show what the read populated: only
 * ids after a write, names and contacts on reads. `inventories` shows each line's
 * inventory as the populated object (the single read) instead of its id.
 */
export function toSaleOrderResponse(order: SaleOrder, inventories = false) {
  return compact({
    id: order.id,
    invoiceNumber: order.invoiceNumber,
    customer: compact({
      id: order.customerId,
      name: order.customer?.name,
      email: order.customer?.email,
      phone: order.customer?.phone,
    }),
    organization: compact({
      id: order.organizationId,
      tradeName: order.organization?.tradeName,
      email: order.organization?.email,
    }),
    products: byPosition(order.products).map((line) =>
      compact({
        product: {
          id: line.productId,
          name: line.product?.name ?? line.name,
          code: line.product?.code ?? line.code,
        },
        quantity: line.quantity,
        wholesalePrice: line.wholesalePrice,
        retailPrice: line.retailPrice,
        discount: line.discount,
        tax: line.tax,
        total: line.total,
        inventory:
          inventories && line.inventory
            ? {
                _id: line.inventory.id,
                name: line.inventory.name,
                location: line.inventory.location,
              }
            : line.inventoryId,
      }),
    ),
    expectedDeliveryDate: order.expectedDeliveryDate,
    currency: order.currency,
    status: order.status,
    notes: order.notes,
    createdBy: compact({
      id: order.createdById,
      name: order.createdBy?.name,
      email: order.createdBy?.email,
    }),
    shippingCost: order.shippingCost,
    totalAmount: order.totalAmount,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  });
}

export type SaleOrderResponse = ReturnType<typeof toSaleOrderResponse>;
