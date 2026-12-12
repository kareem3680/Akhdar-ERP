import { randomBytes } from 'node:crypto';
import { Department } from '../../src/modules/organization/departments/department.entity.js';
import { Employee } from '../../src/modules/organization/employees/employee.entity.js';
import { Organization } from '../../src/modules/organization/organizations/organization.entity.js';
import type { TestApp } from './test-app.js';

/** Inserts a department directly, with a unique letters-only name. */
export async function createDepartmentRow(
  testApp: TestApp,
): Promise<Department> {
  const departments = testApp.dataSource.getRepository(Department);
  const name = Array.from(randomBytes(10), (byte) =>
    String.fromCharCode(97 + (byte % 26)),
  ).join('');
  return departments.save(departments.create({ name }));
}

/** Inserts an employee directly. */
export async function createEmployee(
  testApp: TestApp,
  departmentId: string,
  overrides: Partial<Employee> = {},
): Promise<Employee> {
  const employees = testApp.dataSource.getRepository(Employee);
  const tag = randomBytes(6).toString('hex');
  return employees.save(
    employees.create({
      name: `Employee ${tag}`,
      jobTitle: 'Engineer',
      nationalId: tag,
      email: `${tag}@example.com`,
      phone: '01012345678',
      departmentId,
      workLocation: 'Cairo',
      levelOfExperience: 'mid',
      employmentType: 'full_time',
      salary: 17600,
      employmentDate: new Date('2020-01-01'),
      ...overrides,
    }),
  );
}

/** Inserts an organization owned by the user directly. */
export async function createOrganizationRow(
  testApp: TestApp,
  userId: string,
): Promise<Organization> {
  const organizations = testApp.dataSource.getRepository(Organization);
  const tag = randomBytes(6).toString('hex');
  return organizations.save(
    organizations.create({
      tradeName: `Org ${tag}`,
      address: 'Mansoura, Egypt',
      country: 'Egypt',
      email: `org-${tag}@example.com`,
      userId,
    }),
  );
}
