import { compact } from '../../../common/utils/compact.js';
import type { PurchaseOrder } from './purchase-order.entity.js';
import { byPosition } from './purchase-orders.repository.js';

/**
 * The legacy `sanitizePurchaseOrder` shape. References show what the read populated:
 * only ids after a write, names and contacts on reads. `inventories` shows each line's
 * inventory as the populated object (the single read) instead of its id.
 */
export function toPurchaseOrderResponse(
  order: PurchaseOrder,
  inventories = false,
) {
  return compact({
    id: order.id,
    invoiceNumber: order.invoiceNumber,
    supplier: compact({
      id: order.supplierId,
      name: order.supplier?.name,
      email: order.supplier?.email,
      phone: order.supplier?.phone,
    }),
    organization: compact({
      id: order.organizationId,
      tradeName: order.organization?.tradeName,
      email: order.organization?.email,
    }),
    products: byPosition(order.products).map((line) =>
      compact({
        product: { id: line.productId, name: line.product?.name ?? line.name },
        quantity: line.quantity,
        deliveredQuantity: line.deliveredQuantity,
        remainingQuantity: line.remainingQuantity,
        retailPrice: line.retailPrice,
        wholesalePrice: line.wholesalePrice,
        discount: line.discount,
        total: line.total,
        inventory:
          inventories && line.inventory
            ? {
                _id: line.inventory.id,
                name: line.inventory.name,
                location: line.inventory.location,
                capacity: line.inventory.capacity,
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
    totalAmount: order.totalAmount,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  });
}

export type PurchaseOrderResponse = ReturnType<typeof toPurchaseOrderResponse>;
