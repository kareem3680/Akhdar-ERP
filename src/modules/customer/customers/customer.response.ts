import { compact } from '../../../common/utils/compact.js';
import type { Customer } from './customer.entity.js';
import type { CustomerOrganizationRef } from './customers.repository.js';

/** The legacy `sanitizeCustomer` shape. */
export function toCustomerResponse(
  customer: Customer,
  organizations: CustomerOrganizationRef[],
) {
  return compact({
    id: customer.id,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    currency: customer.currency,
    notes: customer.notes,
    address: customer.address,
    country: customer.country,
    city: customer.city,
    taxNumber: customer.taxNumber,
    status: customer.status,
    organizations,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  });
}

export type CustomerResponse = ReturnType<typeof toCustomerResponse>;
