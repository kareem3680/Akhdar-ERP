import { applyDecorators } from '@nestjs/common';
import {
  IsArray,
  IsInt,
  IsMongoId,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  IsLegacyFloat,
  OptionalField,
  ToNumber,
  Trim,
} from '../../../../common/validation/legacy-validators.js';

const price = (message: string) => IsLegacyFloat({ min: 0 }, { message });

/** The legacy product validators, field by field (create and update share them). */
export const ProductField = {
  name: () =>
    applyDecorators(
      Trim(),
      MinLength(2, { message: 'Product name must be at least 2 characters' }),
      MaxLength(100, {
        message: 'Product name must be at most 100 characters',
      }),
    ),
  code: () =>
    applyDecorators(
      Trim(),
      MinLength(2, { message: 'Product code must be at least 2 characters' }),
    ),
  wholesalePrice: () => price('wholesalePrice must be a positive number'),
  retailPrice: () => price('retailPrice must be a positive number'),
  tax: () => price('Tax must be a positive number'),
  description: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      MinLength(5, { message: 'Description must be at least 5 characters' }),
      MaxLength(500, {
        message: 'Description must be at most 500 characters',
      }),
    ),
  category: () => IsMongoId({ message: 'Invalid Category ID Format' }),
  unit: () =>
    applyDecorators(
      OptionalField(),
      ToNumber(),
      IsInt({ message: 'Unit must be a positive integer' }),
      Min(0, { message: 'Unit must be a positive integer' }),
    ),
  img: () =>
    applyDecorators(
      OptionalField(),
      IsArray({ message: 'Images must be an array' }),
      IsString({ each: true, message: 'Each image must be a string (URL)' }),
    ),
};
