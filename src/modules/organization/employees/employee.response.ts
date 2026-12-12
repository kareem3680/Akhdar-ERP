import { compact } from '../../../common/utils/compact.js';
import type { Employee } from './employee.entity.js';

const wholeYearsSince = (date: Date, now: Date): number =>
  Math.floor(
    Math.abs(now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24 * 365.25),
  );

/**
 * How the department and manager references appear: ids after a write, the populated
 * objects of the legacy list (lean) or single read (documents with their virtuals).
 */
export type EmployeeView = 'ids' | 'list' | 'detail';

function department(employee: Employee, view: EmployeeView) {
  const loaded = employee.department;
  if (view === 'ids' || !loaded) return employee.departmentId;
  return compact({
    _id: loaded.id,
    name: loaded.name,
    code: loaded.code,
    ...(view === 'detail'
      ? { description: loaded.description, id: loaded.id }
      : {}),
  });
}

function manager(employee: Employee, view: EmployeeView, now: Date) {
  const loaded = employee.manager;
  if (view === 'ids' || !loaded) return employee.managerId;
  return compact({
    _id: loaded.id,
    name: loaded.name,
    email: loaded.email,
    phone: loaded.phone,
    employeeId: loaded.employeeId,
    ...(view === 'detail'
      ? {
          jobTitle: loaded.jobTitle,
          experienceInYears: loaded.employmentDate
            ? wholeYearsSince(loaded.employmentDate, now)
            : 0,
          age: loaded.birthDate ? wholeYearsSince(loaded.birthDate, now) : null,
          id: loaded.id,
        }
      : {}),
  });
}

/** The legacy `sanitizeEmployee` shape. */
export function toEmployeeResponse(
  employee: Employee,
  view: EmployeeView = 'ids',
  now = new Date(),
) {
  const shift = compact({
    start: employee.shift?.start,
    end: employee.shift?.end,
  });
  return compact({
    id: employee.id,
    employeeId: employee.employeeId,
    name: employee.name,
    avatar: employee.avatar,
    jobTitle: employee.jobTitle,
    nationalId: employee.nationalId,
    address: employee.address,
    email: employee.email,
    phone: employee.phone,
    birthDate: employee.birthDate,
    alternativePhone: employee.alternativePhone,
    department: department(employee, view),
    workLocation: employee.workLocation,
    shift: Object.keys(shift).length > 0 ? shift : undefined,
    bonus: employee.bonus,
    role: employee.role,
    levelOfExperience: employee.levelOfExperience,
    employmentType: employee.employmentType,
    manager: manager(employee, view, now),
    salary: employee.salary,
    employmentDate: employee.employmentDate,
    active: employee.active,
    documents: (employee.documents ?? []).map((document) =>
      compact({
        fileId: document.fileId,
        viewLink: document.viewLink,
        downloadLink: document.downloadLink,
      }),
    ),
    createdAt: employee.createdAt,
    updatedAt: employee.updatedAt,
  });
}
