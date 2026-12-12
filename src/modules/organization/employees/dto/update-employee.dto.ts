import { IsString } from 'class-validator';
import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import { EmployeeField, ShiftDto } from './employee-fields.js';

/**
 * The legacy update validator, plus the other profile fields the legacy update stored
 * (job title, department, work location, experience, employment date, shift, avatar URL).
 */
export class UpdateEmployeeDto {
  @OptionalField()
  @EmployeeField.name()
  name?: string;

  @OptionalField()
  @EmployeeField.email()
  email?: string;

  @OptionalField()
  @EmployeeField.phone()
  phone?: string;

  @OptionalField()
  @EmployeeField.nationalId()
  nationalId?: string;

  @OptionalField()
  @EmployeeField.jobTitle()
  jobTitle?: string;

  @OptionalField()
  @EmployeeField.department()
  department?: string;

  @OptionalField()
  @EmployeeField.workLocation()
  workLocation?: string;

  /** Checked as in legacy, but never stored: the legacy update dropped `role`. */
  @EmployeeField.role()
  role?: string;

  @EmployeeField.manager()
  manager?: string;

  @OptionalField()
  @EmployeeField.salary()
  salary?: number;

  @OptionalField()
  @EmployeeField.employmentDate()
  employmentDate?: string;

  @OptionalField()
  @EmployeeField.levelOfExperience()
  levelOfExperience?: string;

  @OptionalField()
  @EmployeeField.employmentType()
  employmentType?: string;

  @EmployeeField.alternativePhone()
  alternativePhone?: string;

  @EmployeeField.birthDate()
  birthDate?: string;

  @EmployeeField.bonus()
  bonus?: number;

  @EmployeeField.address()
  address?: string;

  @EmployeeField.shift()
  shift?: ShiftDto;

  @OptionalField()
  @IsString({ message: 'Avatar must be a string' })
  avatar?: string;
}
