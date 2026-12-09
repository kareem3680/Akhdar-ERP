import { IsMongoId, IsNotEmpty } from 'class-validator';
import type { OrganizationStatus } from '../organization.entity.js';
import { OrganizationField } from './organization-fields.js';

export class CreateOrganizationDto {
  @IsNotEmpty({ message: 'Enter trade name' })
  @OrganizationField.tradeName()
  tradeName!: string;

  @IsNotEmpty({ message: 'Enter address' })
  @OrganizationField.address()
  address!: string;

  @IsNotEmpty({ message: "Enter organization's country" })
  @OrganizationField.country()
  country!: string;

  @IsNotEmpty({ message: 'Enter email' })
  @OrganizationField.email()
  email!: string;

  @IsNotEmpty({ message: 'User ID is required' })
  @IsMongoId({ message: 'Invalid User ID format' })
  userId!: string;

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
