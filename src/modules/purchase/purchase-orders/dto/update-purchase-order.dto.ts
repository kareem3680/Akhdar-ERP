import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import type { PurchaseOrderStatus } from '../purchase-order.entity.js';
import {
  PurchaseOrderField,
  type PurchaseOrderLineDto,
} from './purchase-order-fields.js';

/**
 * The fields legacy validated on update. `products` replaces every line, so each line is
 * complete as on create; `status` follows the status transitions.
 */
export class UpdatePurchaseOrderDto {
  @OptionalField()
  @PurchaseOrderField.supplierId()
  supplierId?: string;

  @OptionalField()
  @PurchaseOrderField.products()
  products?: PurchaseOrderLineDto[];

  @OptionalField()
  @PurchaseOrderField.expectedDeliveryDate()
  expectedDeliveryDate?: string;

  @OptionalField()
  @PurchaseOrderField.status()
  status?: PurchaseOrderStatus;

  @PurchaseOrderField.notes()
  notes?: string;
}
