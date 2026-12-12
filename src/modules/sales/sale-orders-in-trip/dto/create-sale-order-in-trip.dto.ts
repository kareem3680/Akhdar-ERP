import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsISO8601,
  IsMongoId,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator';
import {
  IsLegacyFloat,
  IsNumeric,
  OptionalField,
  ToNumber,
} from '../../../../common/validation/legacy-validators.js';

export class TripGoodDto {
  @IsNotEmpty({ message: 'Product is required' })
  @IsMongoId({ message: 'Invalid product ID format' })
  product!: string;

  @OptionalField()
  @IsString({ message: 'Code must be a string' })
  code?: string;

  @IsNotEmpty({ message: 'Unit is required' })
  @ToNumber()
  @IsNumeric('Unit must be a number')
  unit!: number;

  @IsNotEmpty({ message: 'wholesalePrice is required' })
  @ToNumber()
  @IsNumeric('wholesalePrice must be a number')
  wholesalePrice!: number;

  @OptionalField()
  @IsNumeric('Discount must be a number')
  @IsLegacyFloat(
    { min: 0, max: 100 },
    { message: 'Discount must be between 0 and 100' },
  )
  discount?: number;
}

export class CreateSaleOrderInTripDto {
  @IsNotEmpty({ message: 'Customer is required' })
  @IsMongoId({ message: 'Invalid customer ID format' })
  customer!: string;

  @OptionalField()
  @IsISO8601({}, { message: 'Order date must be a valid date' })
  orderDate?: string;

  @IsArray({ message: 'Goods must be an array with at least one item' })
  @ArrayMinSize(1, {
    message: 'Goods must be an array with at least one item',
  })
  @ValidateNested({ each: true })
  @Type(() => TripGoodDto)
  goods!: TripGoodDto[];
}
