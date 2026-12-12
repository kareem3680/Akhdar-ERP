import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import { ProductField } from './product-fields.js';

/** The legacy update validator; `img` is validated but only uploaded files replace images. */
export class UpdateProductDto {
  @OptionalField()
  @ProductField.name()
  name?: string;

  @OptionalField()
  @ProductField.code()
  code?: string;

  @OptionalField()
  @ProductField.wholesalePrice()
  wholesalePrice?: number;

  @OptionalField()
  @ProductField.retailPrice()
  retailPrice?: number;

  @OptionalField()
  @ProductField.tax()
  tax?: number;

  @ProductField.description()
  description?: string;

  @OptionalField()
  @ProductField.category()
  category?: string;

  @ProductField.unit()
  unit?: number;

  @ProductField.img()
  img?: string[];
}
