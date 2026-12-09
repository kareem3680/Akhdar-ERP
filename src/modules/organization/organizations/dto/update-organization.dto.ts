import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import type { OrganizationStatus } from '../organization.entity.js';
import { OrganizationField } from './organization-fields.js';

/** The legacy update validator. The owner (`userId`) cannot be changed here. */
export class UpdateOrganizationDto {
  @OptionalField()
  @OrganizationField.tradeName()
  tradeName?: string;

  @OptionalField()
  @OrganizationField.address()
  address?: string;

  @OptionalField()
  @OrganizationField.country()
  country?: string;

  @OptionalField()
  @OrganizationField.email()
  email?: string;

  @OrganizationField.phone()
  phone?: string;

  @OrganizationField.website()
  website?: string;

  @OrganizationField.description()
  description?: string;

  @OrganizationField.status()
  status?: OrganizationStatus;

  @OrganizationField.logo()
  logo?: string;

  @OrganizationField.taxId()
  taxId?: string;

  @OrganizationField.industry()
  industry?: string;

  @OrganizationField.locations()
  locations?: string[];
}
