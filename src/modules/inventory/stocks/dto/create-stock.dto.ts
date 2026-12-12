import { IsMongoId, IsNotEmpty } from 'class-validator';
import { StockField } from './stock-fields.js';

export class CreateStockDto {
  @IsNotEmpty({ message: 'Product ID is required' })
  @IsMongoId({ message: 'Invalid product ID format' })
  productId!: string;

  @IsNotEmpty({ message: 'Quantity is required' })
  @StockField.quantity()
  quantity!: number;

  @StockField.minQuantity()
  minQuantity?: number;

  @StockField.maxQuantity()
  maxQuantity?: number;
}
