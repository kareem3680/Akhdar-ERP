import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import type { StockStatus } from '../stock.entity.js';
import { StockField } from './stock-fields.js';

/** `status` is validated as before, but the quantity decides it (legacy pre-save hook). */
export class UpdateStockDto {
  @OptionalField()
  @StockField.quantity()
  quantity?: number;

  @StockField.minQuantity()
  minQuantity?: number;

  @StockField.maxQuantity()
  maxQuantity?: number;

  @StockField.status()
  status?: StockStatus;
}
