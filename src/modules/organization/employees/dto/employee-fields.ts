import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsMongoId,
  IsNumberString,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
  ValidateBy,
  ValidateNested,
  IsEmail,
} from 'class-validator';
import {
  IsEgyptianOrSaudiMobile,
  IsLegacyFloat,
  OptionalField,
  Trim,
  TrimLowerCase,
} from '../../../../common/validation/legacy-validators.js';
import { EMPLOYMENT_TYPES, EXPERIENCE_LEVELS } from '../employee.entity.js';

/** Roles the legacy validator accepted (the service then narrows them, see employee-roles). */
export const VALIDATOR_ROLES = [
  'admin',
  'employee',
  'manager',
  'HR',
  'CEO',
  'accountant',
  'supervisor',
] as const;

function ageOn(birth: Date, today: Date): number {
  let age = today.getFullYear() - birth.getFullYear();
  const months = today.getMonth() - birth.getMonth();
  if (months < 0 || (months === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

const dateCheck = (
  name: string,
  message: string,
  valid: (date: Date) => boolean,
) =>
  ValidateBy(
    {
      name,
      validator: {
        validate: (value) => {
          if (typeof value !== 'string') return true;
          const date = new Date(value);
          return Number.isNaN(date.getTime()) || valid(date);
        },
      },
    },
    { message },
  );

const notInFuture = (message: string) =>
  dateCheck('notInFuture', message, (date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date <= today;
  });

export class ShiftDto {
  @OptionalField()
  @IsISO8601({}, { message: 'Shift start must be a valid date' })
  start?: string;

  @OptionalField()
  @IsISO8601({}, { message: 'Shift end must be a valid date' })
  end?: string;
}

const mobile = (message: string) => IsEgyptianOrSaudiMobile({ message });

/** The legacy employee validators, field by field (create and update share them). */
export const EmployeeField = {
  name: () =>
    applyDecorators(
      Trim(),
      MinLength(2, { message: 'Name must be at least 2 characters' }),
      MaxLength(100, { message: 'Name must be at most 100 characters' }),
    ),
  email: () =>
    applyDecorators(
      TrimLowerCase(),
      IsEmail({}, { message: 'Email must be valid' }),
    ),
  phone: () =>
    mobile('Phone number must be a valid Egyptian or Saudi mobile number'),
  nationalId: () =>
    applyDecorators(
      Length(14, 14, { message: 'National ID must be 14 characters' }),
      IsNumberString(
        { no_symbols: true },
        { message: 'National ID must contain only numbers' },
      ),
      Matches(/^[23]/, { message: 'Invalid Egyptian national ID format' }),
    ),
  jobTitle: () =>
    MinLength(2, { message: 'Job title must be at least 2 characters' }),
  department: () => IsMongoId({ message: 'Invalid department ID format' }),
  workLocation: () => IsString({ message: 'Work location must be a string' }),
  role: () =>
    applyDecorators(
      OptionalField(),
      IsIn(VALIDATOR_ROLES, {
        message:
          'Role must be one of: admin, employee, manager, HR, CEO, accountant, supervisor',
      }),
    ),
  manager: () =>
    applyDecorators(
      OptionalField(),
      IsMongoId({ message: 'Invalid manager ID format' }),
    ),
  salary: () =>
    IsLegacyFloat({ min: 1 }, { message: 'Salary must be greater than 0' }),
  employmentDate: () =>
    applyDecorators(
      IsISO8601({}, { message: 'Employment date must be a valid date' }),
      notInFuture('Employment date cannot be in the future'),
    ),
  levelOfExperience: () =>
    IsIn(EXPERIENCE_LEVELS, {
      message:
        'Level of experience must be one of: junior, mid, senior, expert',
    }),
  employmentType: () =>
    IsIn(EMPLOYMENT_TYPES, { message: 'Invalid employment type' }),
  alternativePhone: () =>
    applyDecorators(
      OptionalField(),
      mobile(
        'Alternative phone must be a valid Egyptian or Saudi mobile number',
      ),
    ),
  birthDate: () =>
    applyDecorators(
      OptionalField(),
      IsISO8601({}, { message: 'Birth date must be a valid date' }),
      dateCheck(
        'minimumAge',
        'Employee must be at least 18 years old',
        (date) => ageOn(date, new Date()) >= 18,
      ),
      dateCheck(
        'maximumAge',
        'Employee cannot be older than 80 years',
        (date) => ageOn(date, new Date()) <= 80,
      ),
    ),
  bonus: () =>
    applyDecorators(
      OptionalField(),
      IsLegacyFloat({ min: 0 }, { message: 'Bonus cannot be negative' }),
    ),
  address: () =>
    applyDecorators(
      OptionalField(),
      IsString({ message: 'Address must be a string' }),
      MaxLength(500, { message: 'Address must be at most 500 characters' }),
    ),
  shift: () =>
    applyDecorators(
      OptionalField(),
      ValidateNested(),
      Type(() => ShiftDto),
    ),
};

/** The legacy minimum salary for a job title, if any (manager 3000, director 5000). */
function minimumSalary(
  jobTitle: unknown,
): { amount: number; message: string } | undefined {
  if (typeof jobTitle !== 'string') return undefined;
  const title = jobTitle.toLowerCase();
  if (title.includes('director'))
    return { amount: 5000, message: 'Director salary should be at least 5000' };
  if (title.includes('manager'))
    return { amount: 3000, message: 'Manager salary should be at least 3000' };
  return undefined;
}

const jobTitleOf = (object: object | undefined): unknown =>
  (object as { jobTitle?: unknown } | undefined)?.jobTitle;

/** Create only: minimum salaries for manager and director job titles. */
export const SalaryForJobTitle = () =>
  ValidateBy({
    name: 'salaryForJobTitle',
    validator: {
      validate: (value, args) => {
        const minimum = minimumSalary(jobTitleOf(args?.object));
        return typeof value !== 'number' || !minimum || value >= minimum.amount;
      },
      defaultMessage: (args) =>
        minimumSalary(jobTitleOf(args?.object))?.message ?? '',
    },
  });
