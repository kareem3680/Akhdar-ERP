import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { Department } from '../src/modules/organization/departments/department.entity.js';
import { Employee } from '../src/modules/organization/employees/employee.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const letters = () =>
  Array.from(randomBytes(8), (byte) =>
    String.fromCharCode(97 + (byte % 26)),
  ).join('');

describe('Departments (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  let userId: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  const createDepartment = async (body: Record<string, unknown> = {}) => {
    const response = await http()
      .post('/api/v1/departments')
      .set(auth())
      .send({ name: `Dept ${letters()}`, ...body });
    expect(response.status).toBe(201);
    return response.body.data as { id: string; name: string; code: string };
  };

  const addEmployee = (departmentId: string, salary: number, active = true) => {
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
        salary,
        employmentDate: new Date('2020-01-01'),
        active,
      }),
    );
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    const created = await createUser(testApp, { role: 'CEO' });
    token = created.token;
    userId = created.user.id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates a department with a lowercase name and a generated code', async () => {
    const name = `Sales ${letters()}`;
    const response = await http()
      .post('/api/v1/departments')
      .set(auth())
      .send({
        name: `  ${name} `,
        code: 'CUSTOM',
        budget: '500000',
        location: 'Cairo HQ',
        createdBy: newObjectId(),
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      message: 'Department created successfully',
      data: expect.objectContaining({
        name: name.toLowerCase(),
        budget: 500000,
        location: 'Cairo HQ',
        color: '#3498db',
        active: true,
        createdBy: userId,
      }),
    });
    expect(response.body.data.code).toMatch(/^SAL\d{3}$/);
    expect(response.body.data).not.toHaveProperty('employeeCount');
  });

  it('answers the legacy field errors', async () => {
    const existing = await createDepartment();
    const duplicate = await http()
      .post('/api/v1/departments')
      .set(auth())
      .send({ name: existing.name.toUpperCase(), manager: newObjectId() });
    expect(duplicate.status).toBe(400);
    expect(
      (duplicate.body.errors as { msg: string }[]).map((e) => e.msg),
    ).toEqual(['Department name already exists', 'Manager employee not found']);

    const invalid = await http()
      .post('/api/v1/departments')
      .set(auth())
      .send({ name: 'R&D 1', budget: -1, color: 'blue', code: 'ab' });
    expect(
      (invalid.body.errors as { msg: string }[]).map((e) => e.msg),
    ).toEqual(
      expect.arrayContaining([
        'Department name can only contain letters and spaces',
        'Budget cannot be negative',
        'Invalid color code. Must be a valid HEX color',
        'Department code must be between 3 and 10 characters',
        'Department code must be uppercase',
      ]),
    );
  });

  it('lists departments with the salary statistics of active employees', async () => {
    const department = await createDepartment();
    await addEmployee(department.id, 1000);
    await addEmployee(department.id, 3000);
    await addEmployee(department.id, 9000, false);

    const response = await http()
      .get(`/api/v1/departments?name=${encodeURIComponent(department.name)}`)
      .set(auth());
    expect(response.status).toBe(200);
    expect(response.body.message).toBe('Departments fetched successfully');
    expect(response.body.data).toEqual([
      expect.objectContaining({
        id: department.id,
        employeeCount: 2,
        totalSalary: 4000,
        avgSalary: 2000,
        minSalary: 1000,
        maxSalary: 3000,
      }),
    ]);
  });

  it('shows a department with its active employees and statistics', async () => {
    const department = await createDepartment();
    const employee = await addEmployee(department.id, 2500);

    const response = await http()
      .get(`/api/v1/departments/${department.id}`)
      .set(auth());
    expect(response.status).toBe(200);
    expect(response.body.data.employees).toEqual([
      expect.objectContaining({
        _id: employee.id,
        id: employee.id,
        name: employee.name,
        employeeId: employee.employeeId,
        jobTitle: 'Engineer',
        age: null,
      }),
    ]);
    expect(response.body.data.stats).toEqual({
      employeeCount: 1,
      totalSalary: 2500,
      avgSalary: 2500,
      minSalary: 2500,
      maxSalary: 2500,
    });

    const missing = newObjectId();
    const notFound = await http()
      .get(`/api/v1/departments/${missing}`)
      .set(auth());
    expect(notFound.status).toBe(404);
    expect(notFound.body.message).toBe(
      `🛑 No document for this ID: ${missing}`,
    );
  });

  it('updates the sent fields, including the code', async () => {
    const department = await createDepartment();
    const response = await http()
      .patch(`/api/v1/departments/${department.id}`)
      .set(auth())
      .send({
        name: 'Renamed Unit',
        code: `R${letters().slice(0, 5).toUpperCase()}`,
      });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ name: 'renamed unit' });

    const same = await http()
      .patch(`/api/v1/departments/${department.id}`)
      .set(auth())
      .send({ name: 'RENAMED UNIT' });
    expect(same.status).toBe(200);

    const missing = newObjectId();
    const notFound = await http()
      .patch(`/api/v1/departments/${missing}`)
      .set(auth())
      .send({ location: 'x' });
    expect(notFound.status).toBe(404);
    expect(notFound.body.message).toBe(
      `🛑 Cannot update. No department found with ID: ${missing}`,
    );
  });

  it('refuses to delete a department with active employees, then with inactive ones', async () => {
    const department = await createDepartment();
    const employee = await addEmployee(department.id, 1000);

    const active = await http()
      .delete(`/api/v1/departments/${department.id}`)
      .set(auth());
    expect(active.status).toBe(400);
    expect(active.body.message).toBe(
      'Cannot delete department. It has 1 active employee(s).',
    );

    await testApp.dataSource
      .getRepository(Employee)
      .update({ id: employee.id }, { active: false });
    const referenced = await http()
      .delete(`/api/v1/departments/${department.id}`)
      .set(auth());
    expect(referenced.status).toBe(409);
  });

  it('deletes an empty department', async () => {
    const department = await createDepartment();
    const response = await http()
      .delete(`/api/v1/departments/${department.id}`)
      .set(auth());
    expect(response.status).toBe(204);
    expect(
      await testApp.dataSource
        .getRepository(Department)
        .existsBy({ id: department.id }),
    ).toBe(false);
  });

  it('summarises active departments', async () => {
    const department = await createDepartment();
    await addEmployee(department.id, 4000);

    const response = await http()
      .get('/api/v1/departments/stats/overview')
      .set(auth());
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      message: 'Department statistics fetched successfully',
      totalDepartments: expect.any(Number),
      totalEmployees: expect.any(Number),
    });
    expect(response.body.stats).toContainEqual(
      expect.objectContaining({
        departmentId: department.id,
        employeeCount: 1,
        totalSalary: 4000,
      }),
    );
  });
});
