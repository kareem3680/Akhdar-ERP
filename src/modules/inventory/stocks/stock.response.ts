import { compact } from '../../../common/utils/compact.js';
import type { Stock } from './stock.entity.js';

/**
 * The legacy `sanitizeStock` shape. With `populated` (single read), the product,
 * inventory and last editor appear as the legacy populated objects.
 */
export function toStockResponse(stock: Stock, populated = false) {
  const { product, inventory, lastUpdatedBy } = stock;
  return compact({
    id: stock.id,
    productId:
      populated && product
        ? {
            _id: product.id,
            name: product.name,
            code: product.code,
            wholesalePrice: product.wholesalePrice,
          }
        : stock.productId,
    inventoryId:
      populated && inventory
        ? {
            _id: inventory.id,
            name: inventory.name,
            location: inventory.location,
          }
        : stock.inventoryId,
    quantity: stock.quantity,
    minQuantity: stock.minQuantity,
    maxQuantity: stock.maxQuantity,
    status: stock.status,
    availableQuantity: Math.max(0, stock.quantity - (stock.minQuantity || 0)),
    lastUpdatedBy:
      populated && lastUpdatedBy
        ? {
            _id: lastUpdatedBy.id,
            name: lastUpdatedBy.name,
            email: lastUpdatedBy.email,
          }
        : stock.lastUpdatedById,
    transactions: (stock.transactions ?? [])
      .sort((a, b) => a.position - b.position)
      .map((transaction) =>
        compact({
          _id: transaction.id,
          type: transaction.type,
          quantity: transaction.quantity,
          referenceId: transaction.referenceId,
          referenceType: transaction.referenceType,
          notes: transaction.notes,
          performedBy: transaction.performedById,
          date: transaction.date,
        }),
      ),
    isActive: stock.isActive,
    createdAt: stock.createdAt,
    updatedAt: stock.updatedAt,
  });
}
