import { applyDecorators } from '@nestjs/common';
import { Allow, IsIn, IsISO8601, MaxLength, ValidateBy } from 'class-validator';
import { INVOICE_PAYMENT_STATUSES } from '../../../../common/constants/enums.js';
import {
  IsLegacyFloat,
  OptionalField,
  Trim,
} from '../../../../common/validation/legacy-validators.js';

const Notes = () =>
  applyDecorators(
    OptionalField(),
    Trim(),
    MaxLength(1000, { message: 'Notes must be at most 1000 characters' }),
  );

const DueDate = () =>
  applyDecorators(
    OptionalField(),
    IsISO8601({}, { message: 'Due date must be a valid date' }),
    ValidateBy(
      {
        name: 'inFuture',
        validator: {
          validate: (value) =>
            typeof value === 'string' && new Date(value) > new Date(),
        },
      },
      { message: 'Due date must be in the future' },
    ),
  );

export class CreateSaleInvoiceDto {
  @Notes()
  notes?: string;

  @DueDate()
  dueDate?: string;
}

/** The fields legacy validated on update; nothing else is written. */
export class UpdateSaleInvoiceDto {
  @OptionalField()
  @IsIn(INVOICE_PAYMENT_STATUSES, {
    message: 'Payment status must be paid, unpaid, or partial',
  })
  paymentStatus?: (typeof INVOICE_PAYMENT_STATUSES)[number];

  @OptionalField()
  @IsLegacyFloat(
    { min: 0 },
    { message: 'Amount paid must be a positive number' },
  )
  amountPaid?: number;

  @Notes()
  notes?: string;

  @DueDate()
  dueDate?: string;
}

/**
 * Legacy took the payment unvalidated and read only the amount (its method and notes
 * went to a history the schema did not have); the service checks the amount.
 */
export class SaleInvoicePaymentDto {
  @Allow()
  amount?: unknown;
}
