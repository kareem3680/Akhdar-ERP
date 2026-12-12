import { applyDecorators } from '@nestjs/common';
import {
  IsBoolean,
  IsMongoId,
  IsString,
  IsUppercase,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  IsLegacyFloat,
  OptionalField,
  Trim,
} from '../../../../common/validation/legacy-validators.js';

/** The legacy department validators, field by field (create and update share them). */
export const DepartmentField = {
  name: () =>
    applyDecorators(
      Trim(),
      MinLength(2, {
        message: 'Department name must be at least 2 characters',
      }),
      MaxLength(50, {
        message: 'Department name must be at most 50 characters',
      }),
      Matches(/^[a-zA-Z\s\u0600-\u06FF]+$/, {
        message: 'Department name can only contain letters and spaces',
      }),
    ),
  code: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      Length(3, 10, {
        message: 'Department code must be between 3 and 10 characters',
      }),
      IsUppercase({ message: 'Department code must be uppercase' }),
    ),
  description: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      IsString({ message: 'Description must be a string' }),
      MaxLength(500, {
        message: 'Description must be at most 500 characters',
      }),
    ),
  active: () =>
    applyDecorators(
      OptionalField(),
      IsBoolean({ message: 'Active must be true or false' }),
    ),
  manager: () =>
    applyDecorators(
      OptionalField(),
      IsMongoId({ message: 'Invalid manager ID format' }),
    ),
  budget: () =>
    applyDecorators(
      OptionalField(),
      IsLegacyFloat({ min: 0 }, { message: 'Budget cannot be negative' }),
    ),
  location: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      IsString({ message: 'Location must be a string' }),
    ),
  color: () =>
    applyDecorators(
      OptionalField(),
      Matches(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, {
        message: 'Invalid color code. Must be a valid HEX color',
      }),
    ),
};
