import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsMobilePhone,
  IsMongoId,
  IsString,
  IsUrl,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CURRENCIES } from '../../../../common/constants/enums.js';
import {
  IsLegacyFloat,
  OptionalField,
  Trim,
  TrimLowerCase,
} from '../../../../common/validation/legacy-validators.js';
import { PAYMENT_TERMS, SUPPLIER_STATUSES } from '../supplier.entity.js';

const optionalMax = (length: number, message: string) =>
  applyDecorators(
    OptionalField(),
    Trim(),
    IsString({ message }),
    MaxLength(length, { message }),
  );

/** Legacy `isMobilePhone('any')`: with no locale, validator.js accepts any locale. */
const anyMobilePhone = (message: string) =>
  IsMobilePhone(undefined, {}, { message });

/** Legacy `contactPerson` (schema validators: the route validated only its name). */
export class ContactPersonDto {
  @optionalMax(100, 'Contact person name must not exceed 100 characters')
  name?: string;

  @optionalMax(100, 'Position must be at most 100 characters')
  position?: string;

  @OptionalField()
  @Trim()
  @anyMobilePhone('Please provide a valid contact phone number')
  phone?: string;

  @OptionalField()
  @TrimLowerCase()
  @IsEmail({}, { message: 'Please provide a valid contact email' })
  email?: string;
}

/** The legacy supplier validators and schema rules, field by field. */
export const SupplierField = {
  name: () =>
    applyDecorators(
      Trim(),
      Length(2, 100, { message: 'Name must be between 2 and 100 characters' }),
    ),
  email: () =>
    applyDecorators(
      OptionalField(),
      TrimLowerCase(),
      IsEmail({}, { message: 'Please provide a valid email' }),
    ),
  address: () =>
    applyDecorators(
      Trim(),
      Length(5, 500, {
        message: 'Address must be between 5 and 500 characters',
      }),
    ),
  phone: () =>
    applyDecorators(
      Trim(),
      anyMobilePhone('Please provide a valid phone number'),
    ),
  /** One id or a list of ids, as Mongoose cast either into the array. */
  organizationId: () =>
    applyDecorators(
      OptionalField(),
      IsMongoId({ each: true, message: 'Invalid organization ID format' }),
    ),
  taxId: () => optionalMax(50, 'Tax ID must not exceed 50 characters'),
  website: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      IsUrl({}, { message: 'Please provide a valid website URL' }),
    ),
  contactPerson: () =>
    applyDecorators(
      OptionalField(),
      ValidateNested(),
      Type(() => ContactPersonDto),
    ),
  paymentTerms: () =>
    applyDecorators(
      OptionalField(),
      IsIn(PAYMENT_TERMS, { message: 'Invalid payment terms' }),
    ),
  currency: () =>
    applyDecorators(
      OptionalField(),
      IsIn(CURRENCIES, { message: 'Invalid currency' }),
    ),
  rating: () =>
    applyDecorators(
      OptionalField(),
      IsLegacyFloat(
        { min: 1, max: 5 },
        { message: 'Rating must be between 1 and 5' },
      ),
    ),
  notes: () => optionalMax(1000, 'Notes must be at most 1000 characters'),
  status: () =>
    applyDecorators(
      OptionalField(),
      IsIn(SUPPLIER_STATUSES, { message: 'Invalid status' }),
    ),
};
