import { compact } from '../../../common/utils/compact.js';
import type { StockTransfer } from './stock-transfer.entity.js';

const place = (location: { id: string; name: string; location: string }) => ({
  _id: location.id,
  name: location.name,
  location: location.location,
});

/**
 * The legacy `sanitizeStockTransfer` shape. With `populated` (reads), the locations, the
 * creator and the products appear as the legacy populated objects (`withPrices` adds the
 * prices the transfer document showed); otherwise as ids (the create response).
 */
export function toStockTransferResponse(
  transfer: StockTransfer,
  populated = false,
  withPrices = false,
) {
  const items = [...(transfer.products ?? [])].sort(
    (a, b) => a.position - b.position,
  );
  const reference = <T>(
    id: string | null,
    loaded: T | null | undefined,
    map: (value: T) => object,
  ) => (populated ? (loaded ? map(loaded) : null) : id);
  return compact({
    id: transfer.id,
    reference: transfer.reference,
    status: transfer.status,
    from: reference(transfer.fromId, transfer.from, place),
    to:
      transfer.toId === null
        ? null
        : reference(transfer.toId, transfer.to, place),
    toMobileStock:
      transfer.toMobileStockId === null
        ? null
        : reference(
            transfer.toMobileStockId,
            transfer.toMobileStock,
            (mobileStock) => ({ _id: mobileStock.id, name: mobileStock.name }),
          ),
    products: items.map((item) =>
      compact({
        productId: populated
          ? item.product
            ? compact({
                _id: item.product.id,
                name: item.product.name,
                code: item.product.code,
                wholesalePrice: withPrices
                  ? item.product.wholesalePrice
                  : undefined,
                retailPrice: withPrices ? item.product.retailPrice : undefined,
              })
            : null
          : item.productId,
        unit: item.unit,
        name: item.name,
        code: item.code,
      }),
    ),
    shippingCost: transfer.shippingCost,
    notes: transfer.notes,
    createdBy:
      transfer.createdById === null
        ? null
        : reference(transfer.createdById, transfer.createdBy, (user) => ({
            _id: user.id,
            name: user.name,
            email: user.email,
          })),
    approvedBy: transfer.approvedById,
    createdAt: transfer.createdAt,
    updatedAt: transfer.updatedAt,
    canShip: transfer.status === 'draft',
    canDeliver: transfer.status === 'shipping',
  });
}

export type StockTransferResponse = ReturnType<typeof toStockTransferResponse>;
