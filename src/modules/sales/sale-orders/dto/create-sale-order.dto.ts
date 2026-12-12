import { IsNotEmpty } from 'class-validator';
import type { Currency } from '../../../../common/constants/enums.js';
import { SaleOrderField, type SaleOrderLineDto } from './sale-order-fields.js';

export class CreateSaleOrderDto {
  @IsNotEmpty({ message: 'select customer you want to sell to' })
  @SaleOrderField.customerId()
  customerId!: string;

  @IsNotEmpty({ message: 'select organization' })
  @SaleOrderField.organizationId()
  organizationId!: string;

  @IsNotEmpty({ message: 'Products array is required' })
  @SaleOrderField.products()
  products!: SaleOrderLineDto[];

  @IsNotEmpty({ message: 'Expected delivery date is required' })
  @SaleOrderField.expectedDeliveryDate()
  expectedDeliveryDate!: string;

  @IsNotEmpty({ message: 'Currency is required' })
  @SaleOrderField.currency()
  currency!: Currency;

  @SaleOrderField.notes()
  notes?: string;

  @SaleOrderField.shippingCost()
  shippingCost?: number;
}
