import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import {
  IsLegacyFloat,
  OptionalField,
} from '../../../common/validation/legacy-validators.js';
import {
  PURCHASE_PAYMENT_METHODS,
  type PurchasePaymentMethod,
} from './purchase-invoice-payment.entity.js';

export class CreatePurchasePaymentDto {
  @IsNotEmpty({ message: 'Amount is required' })
  @IsLegacyFloat({ min: 1 }, { message: 'Amount must be a positive number' })
  amount!: number;

  @OptionalField()
  @IsIn(PURCHASE_PAYMENT_METHODS, { message: 'Invalid payment method' })
  paymentMethod?: PurchasePaymentMethod;

  @OptionalField()
  @IsString({ message: 'Notes must be a string' })
  @MaxLength(500, { message: 'Notes must not exceed 500 characters' })
  notes?: string;
}
