import { Type } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  PAYMENT_METHODS,
  type PaymentMethod,
} from '../../../common/constants/enums.js';
import {
  IsLegacyFloat,
  OptionalField,
  Trim,
} from '../../../common/validation/legacy-validators.js';

class BonusDto {
  @OptionalField()
  @IsLegacyFloat({ min: 0 }, { message: 'Bonus amount cannot be negative' })
  amount?: number;

  @OptionalField()
  @IsString({ message: 'Bonus purpose must be a string' })
  @Trim()
  @MaxLength(200, {
    message: 'Bonus purpose must be at most 200 characters',
  })
  purpose?: string;
}

class DeductionDto {
  @OptionalField()
  @IsLegacyFloat({ min: 0 }, { message: 'Deduction amount cannot be negative' })
  amount?: number;

  @OptionalField()
  @IsString({ message: 'Deduction purpose must be a string' })
  @Trim()
  @MaxLength(200, {
    message: 'Deduction purpose must be at most 200 characters',
  })
  purpose?: string;
}

const PAYMENT_METHOD_MESSAGE = 'Invalid payment method';

/**
 * The fields legacy updated, validated as its model and create validator did. A payroll
 * is paid through its route, so `status` cannot be set to `paid` here.
 */
export class UpdatePayrollDto {
  @OptionalField()
  @ValidateNested()
  @Type(() => BonusDto)
  bonus?: BonusDto;

  @OptionalField()
  @ValidateNested()
  @Type(() => DeductionDto)
  deduction?: DeductionDto;

  @OptionalField()
  @IsLegacyFloat({ min: 0 }, { message: 'Overtime cannot be negative' })
  overtime?: number;

  @OptionalField()
  @IsLegacyFloat({ min: 0 }, { message: 'Salary cannot be negative' })
  salary?: number;

  @OptionalField()
  @IsIn(['draft', 'pending', 'cancelled'], {
    message:
      'Status must be draft, pending, or cancelled; pay the payroll to mark it paid',
  })
  status?: 'draft' | 'pending' | 'cancelled';

  @OptionalField()
  @IsIn(PAYMENT_METHODS, { message: PAYMENT_METHOD_MESSAGE })
  paymentMethod?: PaymentMethod;

  @OptionalField()
  @IsISO8601({}, { message: 'Payment date must be a valid date' })
  paymentDate?: string;
}

export class PayPayrollDto {
  @OptionalField()
  @IsIn(PAYMENT_METHODS, { message: PAYMENT_METHOD_MESSAGE })
  paymentMethod?: PaymentMethod;
}
