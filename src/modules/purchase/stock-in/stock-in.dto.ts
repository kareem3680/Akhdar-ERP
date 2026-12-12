import { Type } from 'class-transformer';
import { ArrayMinSize, IsMongoId, ValidateNested } from 'class-validator';
import {
  IsLegacyFloat,
  OptionalField,
} from '../../../common/validation/legacy-validators.js';

/** Presence is checked by the service, with the legacy message. */
export class StockInLineDto {
  @OptionalField()
  @IsMongoId({ message: 'Invalid inventory ID format' })
  inventoryId?: string;

  @OptionalField()
  @IsMongoId({ message: 'Invalid product ID format' })
  productId?: string;

  @OptionalField()
  @IsLegacyFloat(
    { min: 0 },
    { message: 'Delivered quantity must be a positive number' },
  )
  deliveredQuantity?: number;
}

export class StockInDto {
  @ArrayMinSize(1, { message: 'At least one product is required' })
  @ValidateNested({ each: true })
  @Type(() => StockInLineDto)
  products!: StockInLineDto[];
}
