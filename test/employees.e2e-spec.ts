import { randomInt } from 'node:crypto';
import request from 'supertest';
import { PayrollLedger } from '../src/modules/accounting/payrolls/payroll-ledger.js';
import { Payroll } from '../src/modules/accounting/payrolls/payroll.entity.js';
import { Employee } from '../src/modules/organization/employees/employee.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createDepartmentRow, createEmployee } from './utils/organization.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const PDF = Buffer.from('%PDF-1.4\n%%EOF\n');

const nationalId = () =>
  `2${String(randomInt(0, 1e9)).padStart(9, '0')}${String(randomInt(0, 1e4)).padStart(4, '0')}`;

describe('Employees (e2e)', () => {
  let testApp: TestApp;
  let ceoToken: string;
  let adminToken: string;
  let departmentId: string;
  const http = () => request(testApp.app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  const validBody = (overrides: Record<string, unknown> = {}) => ({
    name: 'Mona Ali',
    email: `mona-${randomInt(1e9)}@Example.com`,
    phone: '01012345678',
    nationalId: nationalId(),
    jobTitle: 'Engineer',
    department: departmentId,
    workLocation: 'Cairo',
    salary: 8000,
    employmentDate: '2021-03-01',
    levelOfExperience: 'senior',
    employmentType: 'full_time',
    ...overrides,
  });

  const payrollsOf = (employeeId: string) =>
    testApp.dataSource
      .getRepository(Payroll)
      .find({ where: { employeeId }, order: { date: 'ASC' } });

  beforeAll(async () => {
    testApp = await createTestApp();
    ceoToken = (await createUser(testApp, { role: 'CEO' })).token;
    adminToken = (await createUser(testApp, { role: 'admin' })).token;
    departmentId = (await createDepartmentRow(testApp)).id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  describe('create', () => {
    it('creates an employee with a computed bonus and an opening payroll', async () => {
      const body = validBody();
      const response = await http()
        .post('/api/v1/employees')
        .set(as(ceoToken))
        .send(body);

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        message: 'Employee created successfully',
        data: expect.objectContaining({
          name: 'Mona Ali',
          email: body.email.toLowerCase(),
          department: departmentId,
          role: 'employee',
          bonus: 1200,
          salary: 8000,
          active: true,
          documents: [],
        }),
      });
      expect(response.body.data.employeeId).toEqual(expect.any(Number));

      const payrolls = await payrollsOf(response.body.data.id);
      expect(payrolls).toHaveLength(1);
      const now = new Date();
      expect(payrolls[0]).toMatchObject({
        status: 'pending',
        salary: 8000,
        total: 8000,
        month: now.getMonth() + 1,
        year: now.getFullYear(),
      });
      expect(payrolls[0]?.date).toEqual(
        new Date(now.getFullYear(), now.getMonth(), 1),
      );
    });

    it('accrues the first attendance into the opening payroll, not a second one', async () => {
      const response = await http()
        .post('/api/v1/employees')
        .set(as(ceoToken))
        .send(validBody());
      expect(response.status).toBe(201);
      const employee = await testApp.dataSource
        .getRepository(Employee)
        .findOneByOrFail({ id: response.body.data.id as string });

      await testApp.dataSource.transaction((manager) =>
        testApp.app
          .get(PayrollLedger)
          .accrue(employee, new Date(), { overtime: 1, deduction: 0 }, manager),
      );

      const payrolls = await payrollsOf(employee.id);
      expect(payrolls).toHaveLength(1);
      expect(payrolls[0]?.overtime).toBeGreaterThan(0);
    });

    it('uploads the avatar of a multipart request', async () => {
      const body = validBody();
      let call = http().post('/api/v1/employees').set(as(ceoToken));
      for (const [key, value] of Object.entries(body)) {
        call = call.field(key, String(value));
      }
      const response = await call.attach('avatar', PNG, 'face.png');

      expect(response.status).toBe(201);
      const avatar = response.body.data.avatar as string;
      expect(testApp.images.images.get(avatar)?.folder).toBe('ERP/users');
      expect(response.body.data.salary).toBe(8000);
    });

    it('refuses an avatar that is not an image', async () => {
      const response = await http()
        .post('/api/v1/employees')
        .set(as(ceoToken))
        .field('name', 'Mona Ali')
        .attach('avatar', PDF, 'cv.pdf');
      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Only image files are allowed');
    });

    it('answers the legacy field errors', async () => {
      const taken = await createEmployee(testApp, departmentId, {
        nationalId: nationalId(),
      });
      const response = await http()
        .post('/api/v1/employees')
        .set(as(ceoToken))
        .send(
          validBody({
            email: taken.email,
            nationalId: taken.nationalId,
            manager: newObjectId(),
            department: newObjectId(),
          }),
        );

      expect(response.status).toBe(400);
      expect(
        (response.body.errors as { path: string; msg: string }[]).map(
          ({ path, msg }) => [path, msg],
        ),
      ).toEqual([
        ['email', 'Email already exists'],
        ['nationalId', 'National ID already exists'],
        ['manager', 'Manager not found or is not active'],
        ['department', 'Department not found'],
      ]);
    });

    it('validates the fields', async () => {
      const response = await http()
        .post('/api/v1/employees')
        .set(as(ceoToken))
        .send(
          validBody({
            nationalId: '12345',
            jobTitle: 'Sales Manager',
            salary: 2000,
            birthDate: '2015-01-01',
          }),
        );
      expect(response.status).toBe(400);
      const messages = (response.body.errors as { msg: string }[]).map(
        (error) => error.msg,
      );
      expect(messages).toEqual(
        expect.arrayContaining([
          'National ID must be 14 characters',
          'Manager salary should be at least 3000',
          'Employee must be at least 18 years old',
        ]),
      );
    });

    it('applies the role rules', async () => {
      const ceoAssignsAdmin = await http()
        .post('/api/v1/employees')
        .set(as(ceoToken))
        .send(validBody({ role: 'admin' }));
      expect(ceoAssignsAdmin.status).toBe(403);
      expect(ceoAssignsAdmin.body.message).toBe(
        '🛑 You are not authorized to assign this role',
      );

      const hr = await http()
        .post('/api/v1/employees')
        .set(as(adminToken))
        .send(validBody({ role: 'HR' }));
      expect(hr.status).toBe(400);
      expect(hr.body.message).toBe('🛑 Invalid role');

      const adminAssignsCeo = await http()
        .post('/api/v1/employees')
        .set(as(adminToken))
        .send(validBody({ role: 'CEO' }));
      expect(adminAssignsCeo.status).toBe(201);
      expect(adminAssignsCeo.body.data.role).toBe('CEO');
    });

    it('checks the references before uploading the avatar', async () => {
      const taken = await createEmployee(testApp, departmentId, {
        nationalId: nationalId(),
      });
      const before = testApp.images.images.size;
      let call = http().post('/api/v1/employees').set(as(ceoToken));
      for (const [key, value] of Object.entries(
        validBody({ nationalId: taken.nationalId }),
      )) {
        call = call.field(key, String(value));
      }
      const response = await call.attach('avatar', PNG, 'face.png');
      expect(response.status).toBe(400);
      expect(testApp.images.images.size).toBe(before);
    });
  });

  describe('read', () => {
    it('lists employees with their department and manager', async () => {
      const manager = await createEmployee(testApp, departmentId);
      const employee = await createEmployee(testApp, departmentId, {
        managerId: manager.id,
        documents: [{ fileId: 'f1', viewLink: 'v', downloadLink: 'd' }],
      });

      const response = await http()
        .get('/api/v1/employees')
        .query({ limit: 100 })
        .set(as(ceoToken));
      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Employees fetched successfully');
      const listed = (response.body.data as { id: string }[]).find(
        (item) => item.id === employee.id,
      ) as Record<string, unknown>;
      expect(listed.department).toEqual({
        _id: departmentId,
        name: expect.any(String),
      });
      expect(listed.manager).toEqual({
        _id: manager.id,
        name: manager.name,
        email: manager.email,
        phone: manager.phone,
        employeeId: manager.employeeId,
      });
    });

    it('searches camelCase text columns by keyword', async () => {
      const jobTitle = `Forklift ${randomInt(1e9)}`;
      const employee = await createEmployee(testApp, departmentId, {
        jobTitle,
      });
      const response = await http()
        .get('/api/v1/employees')
        .query({ keyword: jobTitle.toUpperCase() })
        .set(as(ceoToken));
      expect(response.status).toBe(200);
      expect(response.body.data.map((item: { id: string }) => item.id)).toEqual(
        [employee.id],
      );
    });

    it('filters by a reference under its legacy name', async () => {
      const other = await createDepartmentRow(testApp);
      const employee = await createEmployee(testApp, other.id);
      const response = await http()
        .get('/api/v1/employees')
        .query({ department: other.id })
        .set(as(ceoToken));
      expect(response.status).toBe(200);
      expect(response.body.data.map((item: { id: string }) => item.id)).toEqual(
        [employee.id],
      );
    });

    it('reads one employee with the detailed references', async () => {
      const manager = await createEmployee(testApp, departmentId, {
        birthDate: new Date('1990-01-01'),
      });
      const employee = await createEmployee(testApp, departmentId, {
        managerId: manager.id,
      });

      const response = await http()
        .get(`/api/v1/employees/${employee.id}`)
        .set(as(ceoToken));
      expect(response.status).toBe(200);
      expect(response.body.data.manager).toMatchObject({
        _id: manager.id,
        id: manager.id,
        jobTitle: manager.jobTitle,
        experienceInYears: expect.any(Number),
        age: expect.any(Number),
      });
      expect(response.body.data.department).toMatchObject({
        _id: departmentId,
        id: departmentId,
      });

      const missing = newObjectId();
      const notFound = await http()
        .get(`/api/v1/employees/${missing}`)
        .set(as(ceoToken));
      expect(notFound.status).toBe(404);
      expect(notFound.body.message).toBe(
        `🛑 No document for this ID: ${missing}`,
      );

      const invalid = await http()
        .get('/api/v1/employees/not-an-id')
        .set(as(ceoToken));
      expect(invalid.status).toBe(400);
    });
  });

  describe('update', () => {
    it('propagates a new salary to unpaid payrolls and keeps the role', async () => {
      const created = await http()
        .post('/api/v1/employees')
        .set(as(ceoToken))
        .send(validBody());
      const id = created.body.data.id as string;

      const response = await http()
        .patch(`/api/v1/employees/${id}`)
        .set(as(ceoToken))
        .send({ salary: 9000, role: 'manager', name: 'Mona Hassan' });

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Employee updated successfully');
      expect(response.body.data).toMatchObject({
        name: 'Mona Hassan',
        salary: 9000,
        role: 'employee',
      });
      const [payroll] = await payrollsOf(id);
      expect(payroll).toMatchObject({ salary: 9000, total: 9000 });
    });

    it('replaces the avatar and deletes the old one', async () => {
      let call = http().post('/api/v1/employees').set(as(ceoToken));
      for (const [key, value] of Object.entries(validBody())) {
        call = call.field(key, String(value));
      }
      const created = await call.attach('avatar', PNG, 'face.png');
      const oldAvatar = created.body.data.avatar as string;

      const response = await http()
        .patch(`/api/v1/employees/${created.body.data.id}`)
        .set(as(ceoToken))
        .attach('avatar', PNG, 'new.png');
      expect(response.status).toBe(200);
      expect(response.body.data.avatar).not.toBe(oldAvatar);
      expect(testApp.images.deleted).toContain(oldAvatar);
    });

    it('answers 404 and refuses the employee as their own manager', async () => {
      const missing = newObjectId();
      const notFound = await http()
        .patch(`/api/v1/employees/${missing}`)
        .set(as(ceoToken))
        .send({ name: 'Nobody' });
      expect(notFound.status).toBe(404);
      expect(notFound.body.message).toBe(
        `🛑 Cannot update. No employee found with ID: ${missing}`,
      );

      const employee = await createEmployee(testApp, departmentId);
      const self = await http()
        .patch(`/api/v1/employees/${employee.id}`)
        .set(as(ceoToken))
        .send({ manager: employee.id });
      expect(self.status).toBe(400);
      expect(self.body.errors[0].msg).toBe(
        'Employee cannot be their own manager',
      );
    });
  });

  describe('delete and activate', () => {
    it('deactivates, cancels unpaid payrolls and restores them on activation', async () => {
      const created = await http()
        .post('/api/v1/employees')
        .set(as(ceoToken))
        .send(validBody());
      const id = created.body.data.id as string;

      const deleted = await http()
        .delete(`/api/v1/employees/${id}`)
        .set(as(ceoToken));
      expect(deleted.status).toBe(204);
      const stored = await testApp.dataSource
        .getRepository(Employee)
        .findOneByOrFail({ id });
      expect(stored.active).toBe(false);
      expect((await payrollsOf(id))[0]?.status).toBe('cancelled');

      const activated = await http()
        .patch(`/api/v1/employees/activate/${id}`)
        .set(as(ceoToken));
      expect(activated.status).toBe(200);
      expect(activated.body.data.active).toBe(true);
      expect((await payrollsOf(id))[0]?.status).toBe('pending');
    });

    it('lets only admins delete or activate senior employees', async () => {
      const ceo = await createEmployee(testApp, departmentId, { role: 'CEO' });
      const byCeo = await http()
        .delete(`/api/v1/employees/${ceo.id}`)
        .set(as(ceoToken));
      expect(byCeo.status).toBe(403);
      expect(byCeo.body.message).toBe(
        '🛑 You are not authorized to delete this employee',
      );

      const activateByCeo = await http()
        .patch(`/api/v1/employees/activate/${ceo.id}`)
        .set(as(ceoToken));
      expect(activateByCeo.status).toBe(403);

      const byAdmin = await http()
        .delete(`/api/v1/employees/${ceo.id}`)
        .set(as(adminToken));
      expect(byAdmin.status).toBe(204);
    });
  });

  describe('documents', () => {
    it('uploads PDFs and deletes one of them', async () => {
      const employee = await createEmployee(testApp, departmentId);
      const uploaded = await http()
        .post(`/api/v1/employees/documents/${employee.id}`)
        .set(as(ceoToken))
        .attach('documents', PDF, {
          filename: 'a.pdf',
          contentType: 'application/pdf',
        })
        .attach('documents', PDF, {
          filename: 'b.pdf',
          contentType: 'application/pdf',
        });

      expect(uploaded.status).toBe(201);
      expect(uploaded.body).toMatchObject({
        message: 'Employee documents uploaded successfully',
        uploadedCount: 2,
      });
      expect(uploaded.body.employee.documents).toHaveLength(2);
      const fileId = uploaded.body.documents[0].fileId as string;

      const removed = await http()
        .delete(`/api/v1/employees/documents/${employee.id}/${fileId}`)
        .set(as(ceoToken));
      expect(removed.status).toBe(200);
      expect(removed.body).toEqual({
        message: 'Document deleted successfully',
      });
      expect(testApp.documents.files.has(fileId)).toBe(false);
      const stored = await testApp.dataSource
        .getRepository(Employee)
        .findOneByOrFail({ id: employee.id });
      expect(stored.documents.map((document) => document.fileId)).not.toContain(
        fileId,
      );

      const again = await http()
        .delete(`/api/v1/employees/documents/${employee.id}/${fileId}`)
        .set(as(ceoToken));
      expect(again.status).toBe(404);
      expect(again.body.message).toBe('🛑 Document not found');
    });

    it('refuses missing or non-PDF documents and reports storage failures', async () => {
      const employee = await createEmployee(testApp, departmentId);
      const url = `/api/v1/employees/documents/${employee.id}`;

      const none = await http().post(url).set(as(ceoToken));
      expect(none.status).toBe(400);
      expect(none.body.message).toBe(
        '🛑 Please upload at least one document (PDF)',
      );

      const image = await http()
        .post(url)
        .set(as(ceoToken))
        .attach('documents', PNG, {
          filename: 'a.png',
          contentType: 'image/png',
        });
      expect(image.status).toBe(400);
      expect(image.body.message).toBe(
        '🛑 Only PDF files are allowed. Invalid type: image/png',
      );

      const large = await http()
        .post(url)
        .set(as(ceoToken))
        .attach('documents', Buffer.alloc(5 * 1024 * 1024 + 1), {
          filename: 'big.pdf',
          contentType: 'application/pdf',
        });
      expect(large.status).toBe(413);
      expect(large.body.message).toBe('File too large');

      testApp.documents.failNext = true;
      const failed = await http()
        .post(url)
        .set(as(ceoToken))
        .attach('documents', PDF, {
          filename: 'a.pdf',
          contentType: 'application/pdf',
        });
      expect(failed.status).toBe(500);
      expect(failed.body.message).toBe(
        '🛑 Failed to upload employee documents',
      );

      const missing = await http()
        .post(`/api/v1/employees/documents/${newObjectId()}`)
        .set(as(ceoToken))
        .attach('documents', PDF, {
          filename: 'a.pdf',
          contentType: 'application/pdf',
        });
      expect(missing.status).toBe(404);
      expect(missing.body.message).toBe('🛑 Employee not found');
    });
  });
});
