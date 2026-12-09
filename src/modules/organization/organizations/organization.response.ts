import { compact } from '../../../common/utils/compact.js';
import type { Customer } from '../../customer/customers/customer.entity.js';
import type { Organization } from './organization.entity.js';

export interface OrganizationDetails {
  customers?: Customer[];
  employeeCount: number;
}

/** The legacy `sanitizeOrganization` shape; the owner is expanded when it was loaded. */
export function toOrganizationResponse(
  organization: Organization,
  { customers = [], employeeCount }: OrganizationDetails,
) {
  const owner = organization.user;
  return compact({
    id: organization.id,
    tradeName: organization.tradeName,
    address: organization.address,
    locations: organization.locations,
    country: organization.country,
    email: organization.email,
    phone: organization.phone,
    website: organization.website,
    description: organization.description,
    status: organization.status,
    userId: owner
      ? { id: owner.id, name: owner.name, email: owner.email, role: owner.role }
      : { id: organization.userId },
    logo: organization.logo,
    taxId: organization.taxId,
    industry: organization.industry,
    customers: customers.map((customer) =>
      compact({
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        currency: customer.currency,
        status: customer.status,
      }),
    ),
    employeeCount,
    createdAt: organization.createdAt,
    updatedAt: organization.updatedAt,
  });
}

export type OrganizationResponse = ReturnType<typeof toOrganizationResponse>;
