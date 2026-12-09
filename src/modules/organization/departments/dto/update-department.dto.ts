import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import { DepartmentField } from './department-fields.js';

export class UpdateDepartmentDto {
  @OptionalField()
  @DepartmentField.name()
  name?: string;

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
