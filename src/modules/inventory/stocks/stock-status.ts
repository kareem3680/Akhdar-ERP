import type { StockStatus } from './stock.entity.js';

/** The legacy pre-save hook: the status always follows the quantity. */
export function stockStatus(stock: {
  quantity: number;
  minQuantity: number;
  maxQuantity: number;
}): StockStatus {
  if (stock.quantity === 0) return 'out-of-stock';
  if (stock.quantity <= stock.minQuantity) return 'low-stock';
  if (stock.quantity >= stock.maxQuantity) return 'overstock';
  return 'in-stock';
}
