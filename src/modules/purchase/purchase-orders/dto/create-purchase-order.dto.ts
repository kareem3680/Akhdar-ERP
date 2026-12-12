import { IsNotEmpty } from 'class-validator';
import type { Currency } from '../../../../common/constants/enums.js';
import {
  PurchaseOrderField,
  type PurchaseOrderLineDto,
} from './purchase-order-fields.js';

export class CreatePurchaseOrderDto {
  @IsNotEmpty({ message: 'Purchase order must be associated with a supplier' })
  @PurchaseOrderField.supplierId()
  supplierId!: string;

  @IsNotEmpty({ message: 'Purchase order must belong to an organization' })
  @PurchaseOrderField.organizationId()
  organizationId!: string;

  @IsNotEmpty({ message: 'Products array is required' })
  @PurchaseOrderField.products()
  products!: PurchaseOrderLineDto[];

  @IsNotEmpty({ message: 'Expected delivery date is required' })
  @PurchaseOrderField.expectedDeliveryDate()
  expectedDeliveryDate!: string;

  @IsNotEmpty({ message: 'Currency is required' })
  @PurchaseOrderField.currency()
  currency!: Currency;

  @PurchaseOrderField.notes()
  notes?: string;
}
