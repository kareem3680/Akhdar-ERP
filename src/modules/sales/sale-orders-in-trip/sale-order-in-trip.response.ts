import { compact } from '../../../common/utils/compact.js';
import type { SaleOrderInTrip } from './sale-order-in-trip.entity.js';

/**
 * The legacy `sanitizeSaleOrderInTrip` shape. The customer and each good's product are
 * ids after a write and the populated documents on reads (D22); `detail` adds the
 * fields the single read selected.
 */
export function toSaleOrderInTripResponse(
  order: SaleOrderInTrip,
  detail = false,
) {
  const customer = order.customer;
  return compact({
    id: order.id,
    customer: customer
      ? compact({
          _id: customer.id,
          name: customer.name,
          email: customer.email,
          phone: customer.phone,
          address: customer.address,
          taxNumber: detail ? customer.taxNumber : undefined,
        })
      : order.customerId,
    orderDate: order.orderDate,
    goods: [...(order.goods ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((good) => ({
        product: good.product
          ? compact({
              _id: good.product.id,
              name: good.product.name,
              code: good.product.code,
              wholesalePrice: good.product.wholesalePrice,
              description: good.product.description,
              category: good.product.categoryId,
            })
          : good.productId,
        code: good.code,
        unit: good.unit,
        wholesalePrice: good.wholesalePrice,
        discount: good.discount,
        total: good.total,
      })),
    orderNumber: order.orderNumber,
    total: order.total,
  });
}
