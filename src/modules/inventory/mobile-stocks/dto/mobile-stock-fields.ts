import { applyDecorators } from '@nestjs/common';
import { IsInt, IsNumber, IsString, Min, MinLength } from 'class-validator';
import {
  ToNumber,
  Trim,
} from '../../../../common/validation/legacy-validators.js';

const number = (message: string) =>
  applyDecorators(ToNumber(), IsNumber({}, { message }));

/** The legacy mobile stock validators, field by field. */
export const MobileStockField = {
  representative: () => IsString({ message: 'Representative is required' }),
  capacity: () => number('Capacity must be a number'),
  /** Create only: a whole number of at least 1. */
  wholeCapacity: () =>
    applyDecorators(
      IsInt({ message: 'Capacity must be at least 1' }),
      Min(1, { message: 'Capacity must be at least 1' }),
    ),
  name: () =>
    applyDecorators(
      Trim(),
      MinLength(2, { message: 'Name must be at least 2 characters' }),
    ),
  year: () =>
    applyDecorators(
      number('year must be a number'),
      IsInt({ message: 'year must be at least 2000' }),
      Min(2000, { message: 'year must be at least 2000' }),
    ),
  brand: () => MinLength(2, { message: 'brand must be at least 2 characters' }),
};
