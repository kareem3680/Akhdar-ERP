import { IsNotEmpty } from 'class-validator';
import {
  EmployeeField,
  SalaryForJobTitle,
  ShiftDto,
} from './employee-fields.js';

export class CreateEmployeeDto {
  @IsNotEmpty({ message: 'Name is required' })
  @EmployeeField.name()
  name!: string;

  @IsNotEmpty({ message: 'Email is required' })
  @EmployeeField.email()
  email!: string;

  @IsNotEmpty({ message: 'Phone is required' })
  @EmployeeField.phone()
  phone!: string;

  @IsNotEmpty({ message: 'National ID is required' })
  @EmployeeField.nationalId()
  nationalId!: string;

  @IsNotEmpty({ message: 'Job title is required' })
  @EmployeeField.jobTitle()
  jobTitle!: string;

  @IsNotEmpty({ message: 'Department is required' })
  @EmployeeField.department()
  department!: string;

  @IsNotEmpty({ message: 'Work location is required' })
  @EmployeeField.workLocation()
  workLocation!: string;

  @EmployeeField.role()
  role?: string;

  @EmployeeField.manager()
  manager?: string;

  @IsNotEmpty({ message: 'Salary is required' })
  @EmployeeField.salary()
  @SalaryForJobTitle()
  salary!: number;

  @IsNotEmpty({ message: 'Employment date is required' })
  @EmployeeField.employmentDate()
  employmentDate!: string;

  @IsNotEmpty({ message: 'Level of experience is required' })
  @EmployeeField.levelOfExperience()
  levelOfExperience!: string;

  @IsNotEmpty({ message: 'Employment type is required' })
  @EmployeeField.employmentType()
  employmentType!: string;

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
}
