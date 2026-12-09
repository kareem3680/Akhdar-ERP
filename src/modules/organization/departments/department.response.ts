import { compact } from '../../../common/utils/compact.js';
import type { Employee } from '../employees/employee.entity.js';
import type { Department } from './department.entity.js';

/** The legacy `sanitizeDepartment` shape. */
export function toDepartmentResponse(department: Department) {
  return compact({
    id: department.id,
    name: department.name,
    code: department.code,
    description: department.description,
    active: department.active,
    manager: department.managerId,
    budget: department.budget,
    location: department.location,
    color: department.color,
    createdBy: department.createdById,
    createdAt: department.createdAt,
    updatedAt: department.updatedAt,
  });
}

const wholeYearsSince = (date: Date, now: Date): number =>
  Math.floor(
    Math.abs(now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24 * 365.25),
  );

/** A department's employee as the legacy route listed it (selected fields plus virtuals). */
export function toDepartmentEmployee(employee: Employee, now = new Date()) {
  return {
    _id: employee.id,
    name: employee.name,
    email: employee.email,
    employeeId: employee.employeeId,
    jobTitle: employee.jobTitle,
    experienceInYears: employee.employmentDate
      ? wholeYearsSince(employee.employmentDate, now)
      : 0,
    age: employee.birthDate ? wholeYearsSince(employee.birthDate, now) : null,
    id: employee.id,
  };
}
