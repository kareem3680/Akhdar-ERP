import { IsNotEmpty } from 'class-validator';
import { MobileStockField } from './mobile-stock-fields.js';

export class CreateMobileStockDto {
  @IsNotEmpty({ message: 'Representative is required' })
  @MobileStockField.representative()
  representative!: string;

  @IsNotEmpty({ message: 'Capacity is required' })
  @MobileStockField.capacity()
  @MobileStockField.wholeCapacity()
  capacity!: number;

  @IsNotEmpty({ message: 'Name is required' })
  @MobileStockField.name()
  name!: string;

  @IsNotEmpty({ message: 'year is required' })
  @MobileStockField.year()
  year!: number;

  @IsNotEmpty({ message: 'brand is required' })
  @MobileStockField.brand()
  brand!: string;
}
