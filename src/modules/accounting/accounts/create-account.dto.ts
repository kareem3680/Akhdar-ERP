import {
  IsIn,
  IsMongoId,
  IsNotEmpty,
  IsString,
  Length,
  Matches,
} from 'class-validator';
import {
  IsLegacyFloat,
  OptionalField,
  Trim,
} from '../../../common/validation/legacy-validators.js';
import {
  ACCOUNT_CURRENCIES,
  ACCOUNT_TYPES,
  type AccountCurrency,
  type AccountType,
} from './account.entity.js';

/** The legacy validator's fields, plus the free-text `subtype` and `description` the model kept. */
export class CreateAccountDto {
  @IsNotEmpty({ message: 'Account name is required' })
  @Trim()
  @Length(2, 100, {
    message: 'Account name must be between 2 and 100 characters',
  })
  name!: string;

  @IsNotEmpty({ message: 'Account code is required' })
  @Length(2, 20, {
    message: 'Account code must be between 2 and 20 characters',
  })
  @Matches(/^[A-Z0-9]+$/, {
    message: 'Account code must contain only uppercase letters and numbers',
  })
  code!: string;

  @IsNotEmpty({ message: 'Account type is required' })
  @IsIn(ACCOUNT_TYPES, { message: 'Invalid account type' })
  type!: AccountType;

  @OptionalField()
  @IsLegacyFloat({ min: 0 }, { message: 'Amount cannot be negative' })
  amount?: number;

  @OptionalField()
  @IsMongoId({ message: 'Invalid parent account ID' })
  parentAccount?: string;

  @OptionalField()
  @IsIn(ACCOUNT_CURRENCIES, { message: 'Invalid currency' })
  currency?: AccountCurrency;

  @OptionalField()
  @IsString({ message: 'Subtype must be a string' })
  subtype?: string;

  @OptionalField()
  @IsString({ message: 'Description must be a string' })
  description?: string;
}
