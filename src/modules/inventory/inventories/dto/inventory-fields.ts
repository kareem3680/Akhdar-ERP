import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsMongoId,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  IsLegacyFloat,
  OptionalField,
  Trim,
} from '../../../../common/validation/legacy-validators.js';
import { INVENTORY_STATUSES } from '../inventory.entity.js';

/** Mongoose's boolean cast of the strings a form sends. */
const ToBoolean = () =>
  Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  );

/** The legacy inventory validators and schema rules, field by field. */
export const InventoryField = {
  name: () =>
    applyDecorators(
      Trim(),
      Length(2, 100, {
        message: 'Inventory name must be between 2 and 100 characters',
      }),
    ),
  location: () =>
    applyDecorators(
      Trim(),
      Length(2, 200, {
        message: 'Location must be between 2 and 200 characters',
      }),
    ),
  capacity: () =>
    IsLegacyFloat({ min: 1 }, { message: 'Capacity must be at least 1' }),
  organizationId: () =>
    applyDecorators(
      OptionalField(),
      IsMongoId({ message: 'Invalid organization ID format' }),
    ),
  description: () =>
    applyDecorators(
      OptionalField(),
      IsString({ message: 'Description must not exceed 500 characters' }),
      MaxLength(500, { message: 'Description must not exceed 500 characters' }),
    ),
  status: () =>
    applyDecorators(
      OptionalField(),
      IsIn(INVENTORY_STATUSES, { message: 'Invalid status' }),
    ),
  managerId: () =>
    applyDecorators(
      OptionalField(),
      IsMongoId({ message: 'Invalid manager ID format' }),
    ),
  contactPhone: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      Matches(/^([+]?[\d\s\-()]+)?$/, {
        message: 'Please provide a valid phone number',
      }),
    ),
  avatar: () =>
    applyDecorators(
      OptionalField(),
      IsString({ message: 'Avatar must be a string (URL)' }),
    ),
  isActive: () =>
    applyDecorators(
      OptionalField(),
      ToBoolean(),
      IsBoolean({ message: 'isActive must be a boolean value' }),
    ),
};
