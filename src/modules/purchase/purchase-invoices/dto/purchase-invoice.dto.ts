import { applyDecorators } from '@nestjs/common';
import { IsIn, IsISO8601, IsString, MaxLength } from 'class-validator';
import { INVOICE_PAYMENT_STATUSES } from '../../../../common/constants/enums.js';
import type { InvoicePaymentStatus } from '../../../../common/constants/enums.js';
import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import {
  PURCHASE_INVOICE_STATUSES,
  type PurchaseInvoiceStatus,
} from '../purchase-invoice.entity.js';

const notes = () =>
  applyDecorators(
    OptionalField(),
    IsString({ message: 'Notes must be a string' }),
    MaxLength(500, { message: 'Notes must not exceed 500 characters' }),
  );

export class CreatePurchaseInvoiceDto {
  @notes()
  notes?: string;
}

/** The fields legacy validated on update; the rest of the invoice is derived from its order. */
export class UpdatePurchaseInvoiceDto {
  @OptionalField()
  @IsIn(INVOICE_PAYMENT_STATUSES, { message: 'Invalid payment status' })
  paymentStatus?: InvoicePaymentStatus;

  @OptionalField()
  @IsIn(PURCHASE_INVOICE_STATUSES, { message: 'Invalid status' })
  status?: PurchaseInvoiceStatus;

  @OptionalField()
  @IsISO8601({}, { message: 'Due date must be in valid format' })
  dueDate?: string;

  @notes()
  notes?: string;
}
