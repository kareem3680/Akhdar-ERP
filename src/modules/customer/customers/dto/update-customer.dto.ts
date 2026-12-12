import type { Currency } from '../../../../common/constants/enums.js';
import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import type { CustomerStatus } from '../customer.entity.js';
import { CustomerField } from './customer-fields.js';

/** The legacy update validator; `organizationId` replaces the customer's organizations. */
export class UpdateCustomerDto {
  @OptionalField()
  @CustomerField.name()
  name?: string;

  @CustomerField.email()
  email?: string;

  @CustomerField.phone()
  phone?: string;

  @OptionalField()
  @CustomerField.currency()
  currency?: Currency;

  @CustomerField.notes()
  notes?: string;

  @CustomerField.address()
  address?: string;

  @CustomerField.country()
  country?: string;

  @CustomerField.city()
  city?: string;

  @CustomerField.taxNumber()
  taxNumber?: string;

  @CustomerField.status()
  status?: CustomerStatus;

  @CustomerField.organizationId()
  organizationId?: string[];
}
