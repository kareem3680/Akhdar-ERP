import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsMongoId,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  IsLegacyFloat,
  OptionalField,
} from '../../../../common/validation/legacy-validators.js';

export class TransferProductDto {
  @IsNotEmpty({ message: 'Product ID is required' })
  @IsMongoId({ message: 'Invalid product ID' })
  productId!: string;

  @IsNotEmpty({ message: 'Unit is required' })
  @IsLegacyFloat({ min: 1 }, { message: 'Unit must be at least 1' })
  unit!: number;
}

/** One destination: an inventory (`to`) or a mobile stock (`toMobileStock`), checked by the service. */
export class CreateStockTransferDto {
  @IsNotEmpty({ message: 'Source inventory is required' })
  @IsMongoId({ message: 'Invalid source inventory ID' })
  from!: string;

  @OptionalField()
  @IsMongoId({ message: 'Invalid destination inventory ID' })
  to?: string;

  @OptionalField()
  @IsMongoId({ message: 'Invalid destination mobile stock ID' })
  toMobileStock?: string;

  @ArrayMinSize(1, { message: 'At least one product is required' })
  @ValidateNested({ each: true })
  @Type(() => TransferProductDto)
  products!: TransferProductDto[];

  @OptionalField()
  @IsLegacyFloat({ min: 0 }, { message: 'Shipping cost cannot be negative' })
  shippingCost?: number;

  @OptionalField()
  @IsString({ message: 'Notes must be a string' })
  @MaxLength(500, { message: 'Notes cannot exceed 500 characters' })
  notes?: string;
}
