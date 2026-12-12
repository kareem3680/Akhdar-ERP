import { applyDecorators } from '@nestjs/common';
import {
  IsBoolean,
  IsMongoId,
  IsNumber,
  IsString,
  Length,
} from 'class-validator';
import {
  IsLegacyFloat,
  OptionalField,
} from '../../../../common/validation/legacy-validators.js';

const amount = (
  label: string,
  range: { min: number; max?: number },
  rangeMessage: string,
) =>
  applyDecorators(
    OptionalField(),
    IsLegacyFloat(range, { message: rangeMessage }),
    IsNumber({}, { message: `${label} must be a number` }),
  );

/** The legacy representative validators, field by field. */
export const RepresentativeField = {
  region: () =>
    applyDecorators(
      IsString({ message: 'Region must be a string' }),
      Length(2, 50, { message: 'Region must be between 2 and 50 characters' }),
    ),
  territory: () =>
    applyDecorators(
      IsString({ message: 'Territory must be a string' }),
      Length(2, 100, {
        message: 'Territory must be between 2 and 100 characters',
      }),
    ),
  supervisor: () =>
    applyDecorators(
      OptionalField(),
      IsMongoId({ message: 'Invalid supervisor ID format' }),
    ),
  commissionRate: () =>
    amount(
      'Commission rate',
      { min: 0, max: 100 },
      'Commission rate must be between 0 and 100',
    ),
  targetSales: () =>
    amount('Target sales', { min: 0 }, 'Target sales must be at least 0'),
  currentSales: () =>
    amount('Current sales', { min: 0 }, 'Current sales must be at least 0'),
  active: () =>
    applyDecorators(
      OptionalField(),
      IsBoolean({ message: 'Active must be a boolean value' }),
    ),
};
