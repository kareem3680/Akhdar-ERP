import type { PurchaseInvoice } from './purchase-invoice.entity.js';

const ref = <T>(
  id: string,
  loaded: T | undefined,
  populated: boolean,
  map: (value: T) => object,
) => (populated ? (loaded ? map(loaded) : null) : id);

/**
 * The invoice as legacy sent it, the raw document (D22). With `populated` (single read),
 * the order, supplier, organization and products are the legacy populated objects.
 */
export function toPurchaseInvoiceDocument(
  invoice: PurchaseInvoice,
  populated = false,
) {
  return {
    _id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    purchaseOrderId: ref(
      invoice.purchaseOrderId,
      invoice.purchaseOrder,
      populated,
      (order) => ({ _id: order.id, status: order.status }),
    ),
    supplier: ref(
      invoice.supplierId,
      invoice.supplier,
      populated,
      (supplier) => ({
        _id: supplier.id,
        name: supplier.name,
        email: supplier.email,
        phone: supplier.phone,
      }),
    ),
    organization: ref(
      invoice.organizationId,
      invoice.organization,
      populated,
      (organization) => ({
        _id: organization.id,
        tradeName: organization.tradeName,
      }),
    ),
    products: [...(invoice.products ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        _id: item.id,
        product: ref(item.productId, item.product, populated, (product) => ({
          _id: product.id,
          name: product.name,
          code: product.code,
        })),
        code: item.code,
        deliveredQuantity: item.deliveredQuantity,
        quantity: item.quantity,
        wholesalePrice: item.wholesalePrice,
        retailPrice: item.retailPrice,
        total: item.total,
        tax: item.tax,
        inventory: item.inventoryId,
      })),
    paymentStatus: invoice.paymentStatus,
    notes: invoice.notes,
    totalPayment: invoice.totalPayment,
    dueDate: invoice.dueDate,
    status: invoice.status,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  };
}

export type PurchaseInvoiceDocument = ReturnType<
  typeof toPurchaseInvoiceDocument
>;
