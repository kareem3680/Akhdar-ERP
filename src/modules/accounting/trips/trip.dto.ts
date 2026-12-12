import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsISO8601,
  IsMongoId,
  IsNotEmpty,
  IsString,
  MinLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  IsLegacyFloat,
  IsNumeric,
  OptionalField,
  ToNumber,
} from '../../../common/validation/legacy-validators.js';
import {
  TRIP_PRODUCT_STATUSES,
  type TripProductStatus,
} from './trip-product.entity.js';

export const TRIP_STATUSES = ['inprogress', 'completed'] as const;

/** A product line; the legacy schema required the price and at least one unit. */
export class TripProductDto {
  @IsNotEmpty({ message: 'Product ID is required' })
  @IsMongoId({ message: 'Invalid product ID format' })
  product!: string;

  @IsNotEmpty({ message: 'Quantity is required' })
  @ToNumber()
  @IsInt({ message: 'Quantity must be at least 1' })
  @Min(1, { message: 'Quantity must be at least 1' })
  quantity!: number;

  @IsDefined({ message: 'Price is required' })
  @IsLegacyFloat({ min: 0 }, { message: 'Price must be a positive number' })
  price!: number;

  @OptionalField()
  @IsString({ message: 'Notes must be a string' })
  notes?: string;

  @OptionalField()
  @IsIn(TRIP_PRODUCT_STATUSES, { message: 'Invalid product status' })
  status?: TripProductStatus;
}

export class UpdateTripProductDto extends TripProductDto {
  @OptionalField()
  @ToNumber()
  @IsInt({ message: 'Returned quantity must be 0 or more' })
  @Min(0, { message: 'Returned quantity must be 0 or more' })
  returnedQuantity?: number;
}

export class CreateTripDto {
  @IsNotEmpty({ message: 'Representative is required' })
  @IsMongoId({ message: 'Invalid representative ID format' })
  representative!: string;

  @IsNotEmpty({ message: 'Car (mobile stock) is required' })
  @IsMongoId({ message: 'Invalid mobile stock ID format' })
  car!: string;

  @IsNotEmpty({ message: 'Driver is required' })
  @IsString({ message: 'Driver name must be at least 2 characters' })
  @MinLength(2, { message: 'Driver name must be at least 2 characters' })
  driver!: string;

  @IsNotEmpty({ message: 'Location is required' })
  @IsString({ message: 'Location must be a string' })
  location!: string;

  @OptionalField()
  @IsISO8601({}, { message: 'Date must be a valid date' })
  date?: string;

  @OptionalField()
  @IsArray({ message: 'Products must be an array with at least one product' })
  @ArrayMinSize(1, {
    message: 'Products must be an array with at least one product',
  })
  @ValidateNested({ each: true })
  @Type(() => TripProductDto)
  products?: TripProductDto[];
}

/** Every field optional, each validated as on create. */
export class UpdateTripDto {
  @OptionalField()
  @IsMongoId({ message: 'Invalid representative ID format' })
  representative?: string;

  @OptionalField()
  @IsMongoId({ message: 'Invalid mobile stock ID format' })
  car?: string;

  @OptionalField()
  @IsString({ message: 'Driver name must be at least 2 characters' })
  @MinLength(2, { message: 'Driver name must be at least 2 characters' })
  driver?: string;

  @OptionalField()
  @IsString({ message: 'Location must be a string' })
  location?: string;

  @OptionalField()
  @IsISO8601({}, { message: 'Date must be a valid date' })
  date?: string;

  @OptionalField()
  @ToNumber()
  @IsNumeric('Expenses must be a number')
  expenseses?: number;

  @OptionalField()
  @ToNumber()
  @IsNumeric('Sales must be a number')
  sales?: number;

  @OptionalField()
  @IsIn(TRIP_STATUSES, {
    message: "Status must be either 'inprogress' or 'completed'",
  })
  status?: (typeof TRIP_STATUSES)[number];

  @OptionalField()
  @IsArray({ message: 'Products must be an array' })
  @ValidateNested({ each: true })
  @Type(() => UpdateTripProductDto)
  products?: UpdateTripProductDto[];
}

export class CompleteTripDto {
  @OptionalField()
  @ToNumber()
  @IsNumeric('Expenses must be a number')
  expenseses?: number;
}
