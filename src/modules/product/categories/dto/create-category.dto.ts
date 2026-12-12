import { IsNotEmpty } from 'class-validator';
import { CategoryName } from './category-field.js';

export class CreateCategoryDto {
  @IsNotEmpty({ message: 'category name is required' })
  @CategoryName()
  category!: string;
}
