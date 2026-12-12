import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import { MobileStockField } from './mobile-stock-fields.js';

/** Legacy update: any number for the capacity, as long as the stock fits (service). */
export class UpdateMobileStockDto {
  @OptionalField()
  @MobileStockField.representative()
  representative?: string;

  @OptionalField()
  @MobileStockField.capacity()
  capacity?: number;

  @OptionalField()
  @MobileStockField.name()
  name?: string;

  @OptionalField()
  @MobileStockField.year()
  year?: number;

  @OptionalField()
  @MobileStockField.brand()
  brand?: string;
}
