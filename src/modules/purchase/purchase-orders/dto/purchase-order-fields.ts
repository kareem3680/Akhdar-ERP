import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsIn,
  IsInt,
  IsISO8601,
  IsMongoId,
  IsNotEmpty,
  MaxLength,
  Min,
  ValidateBy,
  ValidateNested,
} from 'class-validator';
import { CURRENCIES } from '../../../../common/constants/enums.js';
import {
  IsLegacyFloat,
  OptionalField,
  ToNumber,
  Trim,
} from '../../../../common/validation/legacy-validators.js';
import { PURCHASE_ORDER_STATUSES } from '../purchase-order.entity.js';

const inFuture = () =>
  ValidateBy(
    {
      name: 'inFuture',
      validator: {
        validate: (value) =>
          typeof value === 'string' && new Date(value) > new Date(),
      },
    },
    { message: 'Expected delivery date must be in the future' },
  );

/** One ordered product (legacy `products.*`); its name and total are computed. */
export class PurchaseOrderLineDto {
  @IsNotEmpty({ message: 'Product ID is required' })
  @IsMongoId({ message: 'Invalid Product ID format' })
  productId!: string;

  @IsNotEmpty({ message: 'Product quantity is required' })
  @ToNumber()
  @IsInt({ message: 'Quantity must be at least 1' })
  @Min(1, { message: 'Quantity must be at least 1' })
  quantity!: number;

  @IsNotEmpty({ message: 'enter wholesalePrice of the product' })
  @IsLegacyFloat(
    { min: 0 },
    { message: 'wholesalePrice must be a positive number' },
  )
  wholesalePrice!: number;

  @IsNotEmpty({ message: 'enter retailPrice of the product' })
  @IsLegacyFloat(
    { min: 0 },
    { message: 'retailPrice must be a positive number' },
  )
  retailPrice!: number;

  @OptionalField()
  @IsLegacyFloat(
    { min: 0, max: 100 },
    { message: 'Discount must be between 0 and 100' },
  )
  discount?: number;

  @IsNotEmpty({ message: 'Inventory ID is required' })
  @IsMongoId({ message: 'Invalid Inventory ID format' })
  inventoryId!: string;
}

/** The legacy purchase order validators, field by field. */
export const PurchaseOrderField = {
  supplierId: () => IsMongoId({ message: 'Invalid Supplier ID format' }),
  organizationId: () =>
    IsMongoId({ message: 'Invalid Organization ID format' }),
  products: () =>
    applyDecorators(
      ArrayMinSize(1, { message: 'At least one product is required' }),
      ValidateNested({ each: true }),
      Type(() => PurchaseOrderLineDto),
    ),
  expectedDeliveryDate: () =>
    applyDecorators(
      IsISO8601({}, { message: 'Invalid date format' }),
      inFuture(),
    ),
  currency: () => IsIn(CURRENCIES, { message: 'Invalid currency' }),
  status: () => IsIn(PURCHASE_ORDER_STATUSES, { message: 'Invalid status' }),
  notes: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      MaxLength(1000, { message: 'Notes must be at most 1000 characters' }),
    ),
};
