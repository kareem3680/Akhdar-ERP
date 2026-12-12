import { applyDecorators } from '@nestjs/common';
import { MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../../../common/validation/legacy-validators.js';

/** The legacy category name validator. */
export const CategoryName = () =>
  applyDecorators(
    Trim(),
    MinLength(2, { message: 'category name must be at least 2 characters' }),
    MaxLength(50, { message: 'category name must be at most 50 characters' }),
  );
