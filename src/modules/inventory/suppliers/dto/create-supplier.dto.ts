import { IsNotEmpty } from 'class-validator';
import type { Currency } from '../../../../common/constants/enums.js';
import type { Supplier } from '../supplier.entity.js';
import { ContactPersonDto, SupplierField } from './supplier-fields.js';

export class CreateSupplierDto {
  @IsNotEmpty({ message: 'Supplier name is required' })
  @SupplierField.name()
  name!: string;

  @SupplierField.email()
  email?: string;

  @IsNotEmpty({ message: 'Address is required' })
  @SupplierField.address()
  address!: string;

  @IsNotEmpty({ message: 'Phone number is required' })
  @SupplierField.phone()
  phone!: string;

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
