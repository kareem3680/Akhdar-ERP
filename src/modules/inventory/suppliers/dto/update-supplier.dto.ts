import type { Currency } from '../../../../common/constants/enums.js';
import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import type { Supplier } from '../supplier.entity.js';
import { ContactPersonDto, SupplierField } from './supplier-fields.js';

/**
 * Legacy update: the route validated only `status`, the schema the rest on save.
 * `organizationId` replaces the organizations; `contactPerson` replaces the contact.
 */
export class UpdateSupplierDto {
  @OptionalField()
  @SupplierField.name()
  name?: string;

  @SupplierField.email()
  email?: string;

  @OptionalField()
  @SupplierField.address()
  address?: string;

  @OptionalField()
  @SupplierField.phone()
  phone?: string;

  @SupplierField.organizationId()
  organizationId?: string | string[];

  @SupplierField.taxId()
  taxId?: string;

  @SupplierField.website()
  website?: string;

  @SupplierField.contactPerson()
  contactPerson?: ContactPersonDto;

  @SupplierField.paymentTerms()
  paymentTerms?: Supplier['paymentTerms'];

  @SupplierField.currency()
  currency?: Currency;

  @SupplierField.rating()
  rating?: number;

  @SupplierField.notes()
  notes?: string;

  @SupplierField.status()
  status?: Supplier['status'];
}
