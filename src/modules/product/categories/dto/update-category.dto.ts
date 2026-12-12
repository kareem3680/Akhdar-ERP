import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import { CategoryName } from './category-field.js';

export class UpdateCategoryDto {
  @OptionalField()
  @CategoryName()
  category?: string;
}
