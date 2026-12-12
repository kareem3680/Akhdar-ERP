import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { Customer } from '../src/modules/customer/customers/customer.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createOrganizationRow } from './utils/organization.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const tag = () => randomBytes(5).toString('hex');

describe('Customers (e2e)', () => {
  let testApp: TestApp;
  let employeeToken: string;
  let adminToken: string;
  let ownerId: string;
  const http = () => request(testApp.app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  const organization = () => createOrganizationRow(testApp, ownerId);

  const createCustomer = async (
    body: Record<string, unknown> = {},
    path = '/api/v1/customers',
  ) => {
    const response = await http()
      .post(path)
      .set(as(employeeToken))
      .send({ name: `Customer ${tag()}`, currency: 'EGP', ...body });
    expect(response.status).toBe(201);
    return response.body.data as {
      id: string;
      name: string;
      organizations: { id: string; name: string }[];
    };
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    const employee = await createUser(testApp, { role: 'employee' });
    employeeToken = employee.token;
    ownerId = employee.user.id;
    adminToken = (await createUser(testApp, { role: 'admin' })).token;
  });

  afterAll(async () => {
    await testApp.close();
  });

  describe('create', () => {
    it('creates a customer with its organizations', async () => {
      const first = await organization();
      const response = await http()
        .post('/api/v1/customers')
        .set(as(employeeToken))
        .send({
          name: '  Ahmed Store ',
          email: ` Ahmed-${tag()}@Example.com `,
          phone: '+20 100-123 4567',
          currency: 'SAR',
          organizationId: [first.id.toUpperCase(), first.id],
          isDeleted: true,
        });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        message: 'Customer created successfully',
        data: {
          id: expect.any(String),
          name: 'Ahmed Store',
          email: expect.stringMatching(/^ahmed-[0-9a-f]+@example\.com$/),
          phone: '+20 100-123 4567',
          currency: 'SAR',
          status: 'active',
          organizations: [{ id: first.id, name: first.tradeName }],
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      });
      const stored = await testApp.dataSource
        .getRepository(Customer)
        .findOneOrFail({
          where: { id: response.body.data.id },
          select: { id: true, isDeleted: true },
        });
      expect(stored.isDeleted).toBe(false);
    });

    it('answers the legacy validation errors', async () => {
      const missing = await http()
        .post('/api/v1/customers')
        .set(as(employeeToken))
        .send({
          email: 'nope',
          phone: 'abc',
          currency: 'GBP',
          organizationId: 'x',
        });
      expect(missing.status).toBe(400);
      expect(
        (missing.body.errors as { path: string; msg: string }[]).map(
          ({ path, msg }) => `${path}: ${msg}`,
        ),
      ).toEqual(
        expect.arrayContaining([
          'name: enter your name',
          'email: enter valid email',
          'phone: enter valid phone number',
          'currency: Invalid currency value',
          'organizationId: Organization IDs must be an array',
        ]),
      );

      const unknownOrganization = await http()
        .post('/api/v1/customers')
        .set(as(employeeToken))
        .send({
          name: 'Shop',
          currency: 'EGP',
          organizationId: [newObjectId()],
        });
      expect(unknownOrganization.status).toBe(400);
      expect(unknownOrganization.body.errors[0].msg).toBe(
        'Organization not found',
      );
    });

    it('refuses an email or phone another customer uses', async () => {
      const email = `dup-${tag()}@example.com`;
      const phone = `0100${Date.now() % 1e7}`;
      await createCustomer({ email, phone });

      const sameEmail = await http()
        .post('/api/v1/customers')
        .set(as(employeeToken))
        .send({ name: 'Shop', currency: 'EGP', email: email.toUpperCase() });
      expect(sameEmail.status).toBe(400);
      expect(sameEmail.body.errors[0]).toMatchObject({
        path: 'email',
        msg: 'Email already in use',
      });

      const samePhone = await http()
        .post('/api/v1/customers')
        .set(as(employeeToken))
        .send({ name: 'Shop', currency: 'EGP', phone });
      expect(samePhone.status).toBe(400);
      expect(samePhone.body.message).toBe('Phone number already exists');
    });

    it('creates a customer under an organization, ignoring the body organizations', async () => {
      const parent = await organization();
      const other = await organization();
      const customer = await createCustomer(
        { organizationId: [other.id] },
        `/api/v1/organizations/${parent.id}/customers`,
      );
      expect(customer.organizations).toEqual([
        { id: parent.id, name: parent.tradeName },
      ]);
    });
  });

  describe('read', () => {
    it('lists customers, under an organization only its own, without soft-deleted ones', async () => {
      const parent = await organization();
      const inside = await createCustomer({ organizationId: [parent.id] });
      const outside = await createCustomer();
      const removed = await createCustomer({ organizationId: [parent.id] });
      await http()
        .patch(`/api/v1/customers/soft-delete/${removed.id}`)
        .set(as(employeeToken))
        .expect(200);

      const nested = await http()
        .get(`/api/v1/organizations/${parent.id}/customers`)
        .set(as(employeeToken));
      expect(nested.status).toBe(200);
      expect(nested.body).toMatchObject({
        message: 'Customers fetched successfully',
        results: 1,
        paginationResult: { currentPage: 1, limit: 10, totalDocs: 1 },
      });
      expect(nested.body.data).toEqual([
        expect.objectContaining({
          id: inside.id,
          organizations: [{ id: parent.id, name: parent.tradeName }],
        }),
      ]);

      const all = await http()
        .get('/api/v1/customers')
        .query({ limit: 100, keyword: outside.name })
        .set(as(employeeToken));
      expect(all.body.data.map((item: { id: string }) => item.id)).toEqual([
        outside.id,
      ]);

      const filtered = await http()
        .get('/api/v1/customers')
        .query({ isDeleted: 'true', limit: 100 })
        .set(as(employeeToken));
      expect(
        filtered.body.data.map((item: { id: string }) => item.id),
      ).not.toContain(removed.id);
    });

    it('reads one customer and hides soft-deleted ones', async () => {
      const customer = await createCustomer();
      const found = await http()
        .get(`/api/v1/customers/${customer.id}`)
        .set(as(employeeToken));
      expect(found.status).toBe(200);
      expect(found.body).toMatchObject({
        message: 'Customer retrieved successfully',
        data: { id: customer.id, organizations: [] },
      });

      await http()
        .patch(`/api/v1/customers/soft-delete/${customer.id}`)
        .set(as(employeeToken))
        .expect(200);
      const gone = await http()
        .get(`/api/v1/customers/${customer.id}`)
        .set(as(employeeToken));
      expect(gone.status).toBe(404);
      expect(gone.body.message).toBe(
        `🛑 No document for this ID: ${customer.id}`,
      );

      const invalid = await http()
        .get('/api/v1/customers/123')
        .set(as(employeeToken));
      expect(invalid.status).toBe(400);
      expect(invalid.body.errors[0].msg).toBe('Invalid Customer ID Format');

      const badParent = await http()
        .get('/api/v1/organizations/123/customers')
        .set(as(employeeToken));
      expect(badParent.status).toBe(400);
      expect(badParent.body.errors[0].msg).toBe(
        'Invalid Organization ID Format',
      );
    });
  });

  describe('update', () => {
    it('updates the fields and replaces the organizations', async () => {
      const first = await organization();
      const second = await organization();
      const customer = await createCustomer({ organizationId: [first.id] });

      const response = await http()
        .patch(`/api/v1/customers/${customer.id}`)
        .set(as(employeeToken))
        .send({ city: 'Mansoura', organizationId: [second.id] });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        message: 'Customer updated successfully',
        data: {
          city: 'Mansoura',
          organizations: [{ id: second.id, name: second.tradeName }],
        },
      });

      const untouched = await http()
        .patch(`/api/v1/customers/${customer.id}`)
        .set(as(employeeToken))
        .send({ notes: 'VIP' });
      expect(untouched.body.data.organizations).toEqual([
        { id: second.id, name: second.tradeName },
      ]);
    });

    it('answers duplicates and missing customers like legacy', async () => {
      const email = `taken-${tag()}@example.com`;
      await createCustomer({ email });
      const customer = await createCustomer();

      const duplicate = await http()
        .patch(`/api/v1/customers/${customer.id}`)
        .set(as(employeeToken))
        .send({ email });
      expect(duplicate.status).toBe(400);
      expect(duplicate.body.errors[0].msg).toBe(
        'Email already in use by another customer',
      );

      const own = await http()
        .patch(`/api/v1/customers/${customer.id}`)
        .set(as(employeeToken))
        .send({ name: 'Renamed' });
      expect(own.status).toBe(200);

      const missing = newObjectId();
      const notFound = await http()
        .patch(`/api/v1/customers/${missing}`)
        .set(as(employeeToken))
        .send({ name: 'Nobody' });
      expect(notFound.status).toBe(404);
      expect(notFound.body.message).toBe(
        `🛑 No document for this ID: ${missing}`,
      );
    });
  });

  describe('delete', () => {
    it('soft-deletes once', async () => {
      const customer = await createCustomer();
      const first = await http()
        .patch(`/api/v1/customers/soft-delete/${customer.id}`)
        .set(as(employeeToken));
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({
        message: 'Customer soft deleted successfully',
        data: { id: customer.id, status: 'inactive' },
      });

      const again = await http()
        .patch(`/api/v1/customers/soft-delete/${customer.id}`)
        .set(as(employeeToken));
      expect(again.status).toBe(404);
      expect(again.body.message).toBe('Customer not found');
    });

    it('deletes permanently, admins only', async () => {
      const customer = await createCustomer();
      const byEmployee = await http()
        .delete(`/api/v1/customers/${customer.id}`)
        .set(as(employeeToken));
      expect(byEmployee.status).toBe(403);

      const deleted = await http()
        .delete(`/api/v1/customers/${customer.id}`)
        .set(as(adminToken));
      expect(deleted.status).toBe(204);
      expect(
        await testApp.dataSource
          .getRepository(Customer)
          .existsBy({ id: customer.id }),
      ).toBe(false);

      const again = await http()
        .delete(`/api/v1/customers/${customer.id}`)
        .set(as(adminToken));
      expect(again.status).toBe(404);
      expect(again.body.message).toBe('Customer not found');
    });
  });

  describe('organization links', () => {
    it('adds and removes an organization', async () => {
      const added = await organization();
      const customer = await createCustomer();
      const url = `/api/v1/customers/${customer.id}/organizations/${added.id}`;

      const add = await http().patch(url).set(as(employeeToken));
      expect(add.status).toBe(200);
      expect(add.body).toEqual({
        message: 'Organization added to customer successfully',
        data: expect.objectContaining({
          organizations: [{ id: added.id, name: added.tradeName }],
        }),
      });

      const twice = await http().patch(url).set(as(employeeToken));
      expect(twice.status).toBe(400);
      expect(twice.body.message).toBe(
        'Organization already exists for this customer',
      );

      const remove = await http().delete(url).set(as(employeeToken));
      expect(remove.status).toBe(200);
      expect(remove.body).toEqual({
        message: 'Organization removed from customer successfully',
        data: expect.objectContaining({ organizations: [] }),
      });

      const notLinked = await http().delete(url).set(as(employeeToken));
      expect(notLinked.status).toBe(404);
      expect(notLinked.body.message).toBe(
        'Organization not found for this customer',
      );

      const unknown = await http()
        .patch(
          `/api/v1/customers/${customer.id}/organizations/${newObjectId()}`,
        )
        .set(as(employeeToken));
      expect(unknown.status).toBe(404);
      expect(unknown.body.message).toBe('Organization not found');
    });

    it('uses the inner organization on the nested link route', async () => {
      const parent = await organization();
      const inner = await organization();
      const customer = await createCustomer();

      const response = await http()
        .patch(
          `/api/v1/organizations/${parent.id}/customers/${customer.id}/organizations/${inner.id}`,
        )
        .set(as(employeeToken));
      expect(response.status).toBe(200);
      expect(response.body.data.organizations).toEqual([
        { id: inner.id, name: inner.tradeName },
      ]);
    });
  });
});
