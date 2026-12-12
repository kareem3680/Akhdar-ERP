import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsMongoId,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator';
import {
  IsLegacyFloat,
  OptionalField,
} from '../../../common/validation/legacy-validators.js';

export class JournalEntryLineDto {
  @IsNotEmpty({ message: 'Account ID is required' })
  @IsMongoId({ message: 'Invalid account ID format' })
  accountId!: string;

  @OptionalField()
  @IsString({ message: 'Description must be a string' })
  description?: string;

  @OptionalField()
  @IsLegacyFloat({ min: 0 }, { message: 'Debit must be a non-negative number' })
  debit?: number;

  @OptionalField()
  @IsLegacyFloat(
    { min: 0 },
    { message: 'Credit must be a non-negative number' },
  )
  credit?: number;
}

const LINES_MESSAGE = 'At least 2 lines are required';

export class CreateJournalEntryDto {
  @IsNotEmpty({ message: 'Journal ID is required' })
  @IsMongoId({ message: 'Invalid journal ID format' })
  journalId!: string;

  @IsArray({ message: LINES_MESSAGE })
  @ArrayMinSize(2, { message: LINES_MESSAGE })
  @ValidateNested({ each: true })
  @Type(() => JournalEntryLineDto)
  lines!: JournalEntryLineDto[];

  @OptionalField()
  @IsString({ message: 'Reference must be a string' })
  reference?: string;

  @OptionalField()
  @IsString({ message: 'Notes must be a string' })
  notes?: string;

  @OptionalField()
  @IsISO8601({}, { message: 'Date must be a valid date' })
  date?: string;
}

/**
 * Legacy assigned any field to a draft. These are the entry's own fields, validated as
 * on create; posting goes through its route, so `status` can only stay draft or be void.
 */
export class UpdateJournalEntryDto {
  @OptionalField()
  @IsMongoId({ message: 'Invalid journal ID format' })
  journalId?: string;

  @OptionalField()
  @IsArray({ message: LINES_MESSAGE })
  @ArrayMinSize(2, { message: LINES_MESSAGE })
  @ValidateNested({ each: true })
  @Type(() => JournalEntryLineDto)
  lines?: JournalEntryLineDto[];

  @OptionalField()
  @IsString({ message: 'Reference must be a string' })
  reference?: string;

  @OptionalField()
  @IsString({ message: 'Notes must be a string' })
  notes?: string;

  @OptionalField()
  @IsISO8601({}, { message: 'Date must be a valid date' })
  date?: string;

  @OptionalField()
  @IsIn(['draft', 'void'], {
    message: 'Status must be draft or void; post the entry to post it',
  })
  status?: 'draft' | 'void';
}
