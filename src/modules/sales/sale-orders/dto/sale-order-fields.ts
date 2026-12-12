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
import { SALE_ORDER_STATUSES } from '../sale-order.entity.js';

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

/**
 * One sold product (legacy `products.*`). The stored wholesale price, name, code and
 * total come from the product; the retail price, discount and tax from the request.
 */
export class SaleOrderLineDto {
  @IsNotEmpty({ message: 'select product' })
  @IsMongoId({ message: 'Invalid Product ID format' })
  productId!: string;

  @IsNotEmpty({ message: 'enter quantity' })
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

  @OptionalField()
  @IsLegacyFloat({ min: 0 }, { message: 'Tax must be a positive number' })
  tax?: number;

  @OptionalField()
  @IsMongoId({ message: 'Invalid Inventory ID format' })
  inventoryId?: string;
}

/** The legacy sale order validators, field by field. */
export const SaleOrderField = {
  customerId: () => IsMongoId({ message: 'Invalid Customer ID format' }),
  organizationId: () =>
    IsMongoId({ message: 'Invalid Organization ID format' }),
  products: () =>
    applyDecorators(
      ArrayMinSize(1, { message: 'At least one product is required' }),
      ValidateNested({ each: true }),
      Type(() => SaleOrderLineDto),
    ),
  expectedDeliveryDate: () =>
    applyDecorators(
      IsISO8601({}, { message: 'Invalid date format' }),
      inFuture(),
    ),
  currency: () => IsIn(CURRENCIES, { message: 'Invalid currency' }),
  status: () => IsIn(SALE_ORDER_STATUSES, { message: 'Invalid status' }),
  notes: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      MaxLength(1000, { message: 'Notes must be at most 1000 characters' }),
    ),
  shippingCost: () =>
    applyDecorators(
      OptionalField(),
      IsLegacyFloat(
        { min: 0 },
        { message: 'Shipping cost must be a positive number' },
      ),
    ),
};
