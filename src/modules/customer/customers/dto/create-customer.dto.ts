import { IsNotEmpty } from 'class-validator';
import type { Currency } from '../../../../common/constants/enums.js';
import type { CustomerStatus } from '../customer.entity.js';
import { CustomerField } from './customer-fields.js';

export class CreateCustomerDto {
  @IsNotEmpty({ message: 'enter your name' })
  @CustomerField.name()
  name!: string;

  @CustomerField.email()
  email?: string;

  @CustomerField.phone()
  phone?: string;

  @IsNotEmpty({ message: 'select your currency' })
  @CustomerField.currency()
  currency!: Currency;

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
