import { applyDecorators } from '@nestjs/common';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsMongoId,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CURRENCIES } from '../../../../common/constants/enums.js';
import {
  OptionalField,
  Trim,
  TrimLowerCase,
} from '../../../../common/validation/legacy-validators.js';
import { CUSTOMER_STATUSES } from '../customer.entity.js';

const maxLength = (length: number, label: string) =>
  applyDecorators(
    OptionalField(),
    Trim(),
    MaxLength(length, {
      message: `${label} must be at most ${length} characters`,
    }),
  );

/** The legacy customer validators, field by field (create and update share them). */
export const CustomerField = {
  name: () =>
    applyDecorators(
      Trim(),
      MinLength(2, { message: 'Name must be at least 2 characters' }),
      MaxLength(150, { message: 'Name must be at most 150 characters' }),
    ),
  email: () =>
    applyDecorators(
      OptionalField(),
      TrimLowerCase(),
      IsEmail({}, { message: 'enter valid email' }),
    ),
  phone: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      Matches(/^([+]?[\d\s\-()]+)?$/, { message: 'enter valid phone number' }),
    ),
  currency: () => IsIn(CURRENCIES, { message: 'Invalid currency value' }),
  notes: () => maxLength(1000, 'Notes'),
  address: () => maxLength(500, 'Address'),
  country: () => maxLength(100, 'Country'),
  city: () => maxLength(100, 'City'),
  taxNumber: () => maxLength(100, 'Tax number'),
  status: () =>
    applyDecorators(
      OptionalField(),
      IsIn(CUSTOMER_STATUSES, {
        message: 'Status must be either active or inactive',
      }),
    ),
  organizationId: () =>
    applyDecorators(
      OptionalField(),
      IsArray({ message: 'Organization IDs must be an array' }),
      IsMongoId({ each: true, message: 'Invalid Organization ID format' }),
    ),
};
