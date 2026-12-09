import { IsNotEmpty } from 'class-validator';
import { DepartmentField } from './department-fields.js';

export class CreateDepartmentDto {
  @IsNotEmpty({ message: 'Department name is required' })
  @DepartmentField.name()
  name!: string;

  /** Validated as in legacy, but the stored code is always generated from the name. */
  @DepartmentField.code()
  code?: string;

  @DepartmentField.description()
  description?: string;

  @DepartmentField.active()
  active?: boolean;

  @DepartmentField.manager()
  manager?: string;

  @DepartmentField.budget()
  budget?: number;

  @DepartmentField.location()
  location?: string;

  @DepartmentField.color()
  color?: string;
}
