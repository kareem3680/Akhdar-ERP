import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import type { SaleOrderStatus } from '../sale-order.entity.js';
import { SaleOrderField, type SaleOrderLineDto } from './sale-order-fields.js';

/**
 * The fields legacy validated on update. `products` replaces every line, so each line is
 * complete as on create; `status` follows the status transitions.
 */
export class UpdateSaleOrderDto {
  @OptionalField()
  @SaleOrderField.customerId()
  customerId?: string;

  @OptionalField()
  @SaleOrderField.products()
  products?: SaleOrderLineDto[];

  @OptionalField()
  @SaleOrderField.expectedDeliveryDate()
  expectedDeliveryDate?: string;

  @OptionalField()
  @SaleOrderField.status()
  status?: SaleOrderStatus;

  @SaleOrderField.notes()
  notes?: string;

  @SaleOrderField.shippingCost()
  shippingCost?: number;
}
