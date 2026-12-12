import { IsIn, IsISO8601, IsString, MaxLength } from 'class-validator';
import {
  PAYMENT_METHODS,
  type PaymentMethod,
} from '../../../common/constants/enums.js';
import { OptionalField } from '../../../common/validation/legacy-validators.js';

export class PayInstallmentDto {
  @OptionalField()
  @IsIn(PAYMENT_METHODS, { message: 'Invalid payment method' })
  paymentMethod?: PaymentMethod;

  @OptionalField()
  @IsString({ message: 'Notes must be a string' })
  @MaxLength(500, { message: 'Notes must not exceed 500 characters' })
  notes?: string;

  @OptionalField()
  @IsISO8601({}, { message: 'Payment date must be a valid date' })
  paymentDate?: string;
}
