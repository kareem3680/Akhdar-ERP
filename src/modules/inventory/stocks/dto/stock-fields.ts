import { applyDecorators } from '@nestjs/common';
import { IsIn } from 'class-validator';
import {
  IsLegacyFloat,
  OptionalField,
} from '../../../../common/validation/legacy-validators.js';
import { STOCK_STATUSES } from '../stock.entity.js';

const notNegative = (message: string) => IsLegacyFloat({ min: 0 }, { message });

/** The legacy stock validators, field by field. */
export const StockField = {
  quantity: () => notNegative('Quantity cannot be negative'),
  minQuantity: () =>
    applyDecorators(
      OptionalField(),
      notNegative('Minimum quantity cannot be negative'),
    ),
  maxQuantity: () =>
    applyDecorators(
      OptionalField(),
      notNegative('Maximum quantity cannot be negative'),
    ),
  status: () =>
    applyDecorators(
      OptionalField(),
      IsIn(STOCK_STATUSES, { message: 'Invalid stock status' }),
    ),
};
