import { IsNotEmpty } from 'class-validator';
import { ProductField } from './product-fields.js';

export class CreateProductDto {
  @IsNotEmpty({ message: 'enter product name' })
  @ProductField.name()
  name!: string;

  @IsNotEmpty({ message: 'enter product code' })
  @ProductField.code()
  code!: string;

  @IsNotEmpty({ message: 'enter product wholesalePrice' })
  @ProductField.wholesalePrice()
  wholesalePrice!: number;

  @IsNotEmpty({ message: 'enter product retailPrice' })
  @ProductField.retailPrice()
  retailPrice!: number;

  @IsNotEmpty({ message: 'enter tax for product' })
  @ProductField.tax()
  tax!: number;

  @ProductField.description()
  description?: string;

  @IsNotEmpty({ message: 'select category for your product' })
  @ProductField.category()
  category!: string;

  @ProductField.unit()
  unit?: number;

  /** Image URLs, used when no image file is uploaded. */
  @ProductField.img()
  img?: string[];
}
