import { compact } from '../../../common/utils/compact.js';
import type { Supplier } from './supplier.entity.js';
import type { SupplierOrganizationRef } from './suppliers.repository.js';

/**
 * The legacy `sanitizeSupplier` shape. With `populated` (reads), organizations and the
 * creator appear as the legacy populated objects; otherwise as ids (writes).
 */
export function toSupplierResponse(
  supplier: Supplier,
  organizations: SupplierOrganizationRef[],
  populated = false,
) {
  const contact = compact({
    name: supplier.contactPerson?.name,
    position: supplier.contactPerson?.position,
    phone: supplier.contactPerson?.phone,
    email: supplier.contactPerson?.email,
  });
  const contactPerson = Object.keys(contact).length > 0 ? contact : undefined;
  const creator = supplier.createdBy;
  return compact({
    id: supplier.id,
    name: supplier.name,
    email: supplier.email,
    address: supplier.address,
    phone: supplier.phone,
    organizationId: populated
      ? organizations.map(({ id, tradeName }) => ({ _id: id, tradeName }))
      : organizations.map(({ id }) => id),
    taxId: supplier.taxId,
    website: supplier.website,
    contactPerson,
    paymentTerms: supplier.paymentTerms,
    currency: supplier.currency,
    rating: supplier.rating,
    notes: supplier.notes,
    status: supplier.status,
    createdBy:
      populated && creator
        ? { _id: creator.id, name: creator.name, email: creator.email }
        : supplier.createdById,
    contactInfo: compact({
      name: supplier.name,
      email: supplier.email,
      phone: supplier.phone,
      address: supplier.address,
      contactPerson,
    }),
    organizationsCount: organizations.length,
    createdAt: supplier.createdAt,
    updatedAt: supplier.updatedAt,
  });
}

export type SupplierResponse = ReturnType<typeof toSupplierResponse>;
