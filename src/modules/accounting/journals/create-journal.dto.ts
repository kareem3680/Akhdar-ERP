import { IsIn, IsNotEmpty, Length } from 'class-validator';
import { Trim } from '../../../common/validation/legacy-validators.js';

export const JOURNAL_TYPES = [
  'sales',
  'purchases',
  'payroll',
  'expenses',
  'invoice/payment',
  'general',
  'adjustment',
  'closing',
] as const;

export class CreateJournalDto {
  @IsNotEmpty({ message: 'Journal name is required' })
  @Trim()
  @Length(2, 100, {
    message: 'Journal name must be between 2 and 100 characters',
  })
  name!: string;

  @IsNotEmpty({ message: 'Journal type is required' })
  @IsIn(JOURNAL_TYPES, { message: 'Invalid journal type' })
  journalType!: string;

  @IsNotEmpty({ message: 'Journal code is required' })
  @Length(2, 20, {
    message: 'Journal code must be between 2 and 20 characters',
  })
  code!: string;
}
