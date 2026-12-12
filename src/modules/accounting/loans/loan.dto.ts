import {
  IsIn,
  IsInt,
  IsISO8601,
  IsMongoId,
  IsNotEmpty,
  IsString,
  MaxLength,
  Min,
  ValidateBy,
} from 'class-validator';
import {
  IsLegacyFloat,
  OptionalField,
  ToNumber,
} from '../../../common/validation/legacy-validators.js';
import { LOAN_BORROWER_TYPES, type LoanBorrowerType } from './loan.entity.js';

const notInPast = () =>
  ValidateBy(
    {
      name: 'notInPast',
      validator: {
        validate: (value) =>
          typeof value === 'string' && new Date(value) >= new Date(),
      },
    },
    { message: 'Start date cannot be in the past' },
  );

const DESCRIPTION_LIMIT = 'Description must not exceed 500 characters';

export class CreateLoanDto {
  @IsNotEmpty({ message: 'Borrower type is required' })
  @IsIn(LOAN_BORROWER_TYPES, { message: 'Invalid borrower type' })
  borrowerType!: LoanBorrowerType;

  @IsNotEmpty({ message: 'Borrower is required' })
  @IsMongoId({ message: 'Invalid borrower ID format' })
  borrower!: string;

  @IsNotEmpty({ message: 'Loan amount is required' })
  @IsLegacyFloat({ min: 1 }, { message: 'Loan amount must be at least 1' })
  loanAmount!: number;

  @IsNotEmpty({ message: 'Number of installments is required' })
  @ToNumber()
  @IsInt({ message: 'At least 1 installment is required' })
  @Min(1, { message: 'At least 1 installment is required' })
  installmentNumber!: number;

  @IsNotEmpty({ message: 'Interest rate is required' })
  @IsLegacyFloat({ min: 0 }, { message: 'Interest rate cannot be negative' })
  interestRate!: number;

  @IsNotEmpty({ message: 'Start date is required' })
  @IsISO8601({}, { message: 'Start date must be in valid format' })
  @notInPast()
  startDate!: string;

  @OptionalField()
  @IsString({ message: 'Description must be a string' })
  @MaxLength(500, { message: DESCRIPTION_LIMIT })
  description?: string;
}

/**
 * Legacy assigned any field to a loan. A pending loan's terms can change (validated as on
 * create) and it can be rejected or left pending; approval goes through its route.
 */
export class UpdateLoanDto {
  @OptionalField()
  @IsIn(['pending', 'rejected'], {
    message: 'Invalid loan status; approve the loan to activate it',
  })
  status?: 'pending' | 'rejected';

  @OptionalField()
  @IsLegacyFloat({ min: 0 }, { message: 'Interest rate cannot be negative' })
  interestRate?: number;

  @OptionalField()
  @IsLegacyFloat({ min: 1 }, { message: 'Loan amount must be at least 1' })
  loanAmount?: number;

  @OptionalField()
  @ToNumber()
  @IsInt({ message: 'At least 1 installment is required' })
  @Min(1, { message: 'At least 1 installment is required' })
  installmentNumber?: number;

  @OptionalField()
  @IsISO8601({}, { message: 'Start date must be in valid format' })
  @notInPast()
  startDate?: string;

  @OptionalField()
  @IsString({ message: 'Description must be a string' })
  @MaxLength(500, { message: DESCRIPTION_LIMIT })
  description?: string;
}
