import request from 'supertest';
import { CustomerOrganization } from '../src/modules/customer/customers/customer-organization.entity.js';
import { Customer } from '../src/modules/customer/customers/customer.entity.js';
import { Organization } from '../src/modules/organization/organizations/organization.entity.js';
import { UserOrganization } from '../src/modules/organization/organizations/user-organization.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser, uniqueEmail } from './utils/users.js';

describe('Organizations (e2e)', () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  let admin: { id: string; token: string };
  let owner: { id: string; token: string };
  let other: { id: string; token: string };

  const valid = (userId: string) => ({
    tradeName: '  Tech Solutions  ',
    address: '123 Tech Street, Cairo',
    country: 'Egypt',
    email: `  ${uniqueEmail().toUpperCase()} `,
    phone: '+20 123 456 7890',
    userId,
    locations: [' Cairo ', 'Alexandria'],
  });

  const createOrganization = async (token: string, userId: string) => {
    const response = await http()
      .post('/api/v1/organizations')
      .set(bearer(token))
      .send(valid(userId));
    expect(response.status).toBe(201);
    return response.body.data as { id: string; email: string };
  };

  const addCustomer = async (organizationId: string, isDeleted = false) => {
    const customers = testApp.dataSource.getRepository(Customer);
    const customer = await customers.save(
      customers.create({ name: 'Client', currency: 'EGP', isDeleted }),
    );
    await testApp.dataSource
      .getRepository(CustomerOrganization)
      .insert({ customerId: customer.id, organizationId });
    return customer;
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    const asIds = async (role: 'admin' | 'employee' | 'CEO') => {
      const { user, token } = await createUser(testApp, { role });
      return { id: user.id, token };
    };
    admin = await asIds('admin');
    owner = await asIds('employee');
    other = await asIds('CEO');
  });

  afterAll(async () => {
    await testApp.close();
  });

  describe('create', () => {
    it('stores the trimmed fields, links the owner and answers the legacy shape', async () => {
      const body = valid(owner.id);
      const response = await http()
        .post('/api/v1/organizations')
        .set(bearer(owner.token))
        .send({ ...body, status: 'active', unknownField: 'x' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        message: 'Organization created successfully',
        data: expect.objectContaining({
          tradeName: 'Tech Solutions',
          email: body.email.trim().toLowerCase(),
          locations: ['Cairo', 'Alexandria'],
          status: 'active',
          userId: { id: owner.id },
          logo: '',
          customers: [],
          employeeCount: 1,
        }),
      });
      expect(response.body.data).not.toHaveProperty('website');
      expect(
        await testApp.dataSource.getRepository(UserOrganization).existsBy({
          userId: owner.id,
          organizationId: response.body.data.id,
        }),
      ).toBe(true);
    });

    it('answers the legacy field errors', async () => {
      const existing = await createOrganization(owner.token, owner.id);
      const missingUser = newObjectId();
      const response = await http()
        .post('/api/v1/organizations')
        .set(bearer(owner.token))
        .send({ ...valid(missingUser), email: existing.email });

      expect(response.status).toBe(400);
      expect(response.body.errors).toEqual([
        {
          type: 'field',
          value: existing.email,
          msg: 'Email already in use by another organization',
          path: 'email',
          location: 'body',
        },
        {
          type: 'field',
          value: missingUser,
          msg: 'User not found',
          path: 'userId',
          location: 'body',
        },
      ]);

      const empty = await http()
        .post('/api/v1/organizations')
        .set(bearer(owner.token))
        .send({ phone: 'abc', status: 'closed' });
      const messages = (empty.body.errors as { msg: string }[]).map(
        (error) => error.msg,
      );
      expect(messages).toEqual(
        expect.arrayContaining([
          'Enter trade name',
          'Enter address',
          "Enter organization's country",
          'Enter email',
          'User ID is required',
          'Invalid phone number',
          'Status must be active, inactive, or suspended',
        ]),
      );
    });
  });

  describe('read', () => {
    it('lists only the organizations a non-admin owns, all of them for an admin', async () => {
      const mine = await createOrganization(owner.token, owner.id);
      const theirs = await createOrganization(other.token, other.id);

      const own = await http()
        .get('/api/v1/organizations?limit=1000')
        .set(bearer(owner.token));
      expect(own.status).toBe(200);
      expect(own.body.message).toBe('Organizations fetched successfully');
      const ownIds = (own.body.data as { id: string }[]).map((o) => o.id);
      expect(ownIds).toContain(mine.id);
      expect(ownIds).not.toContain(theirs.id);
      expect(own.body.data[0].userId).toMatchObject({
        id: owner.id,
        role: 'employee',
      });
      expect(own.body.data[0].userId).not.toHaveProperty('passwordHash');

      const all = await http()
        .get('/api/v1/organizations?limit=1000')
        .set(bearer(admin.token));
      const allIds = (all.body.data as { id: string }[]).map((o) => o.id);
      expect(allIds).toEqual(expect.arrayContaining([mine.id, theirs.id]));
    });

    it('shows the owner and active customers, and refuses other non-admins', async () => {
      const organization = await createOrganization(owner.token, owner.id);
      const active = await addCustomer(organization.id);
      await addCustomer(organization.id, true);

      const response = await http()
        .get(`/api/v1/organizations/${organization.id}`)
        .set(bearer(owner.token));
      expect(response.status).toBe(200);
      expect(response.body.data.customers).toEqual([
        { id: active.id, name: 'Client', currency: 'EGP', status: 'active' },
      ]);
      expect(response.body.data.userId).toMatchObject({ id: owner.id });

      const denied = await http()
        .get(`/api/v1/organizations/${organization.id}`)
        .set(bearer(other.token));
      expect(denied.status).toBe(403);
      expect(denied.body).toEqual({
        status: 'fail',
        message: 'Unauthorized to access this organization',
      });

      const asAdmin = await http()
        .get(`/api/v1/organizations/${organization.id}`)
        .set(bearer(admin.token));
      expect(asAdmin.status).toBe(200);
    });

    it('answers 404 for an unknown id and a field error for a malformed one', async () => {
      const id = newObjectId();
      const missing = await http()
        .get(`/api/v1/organizations/${id}`)
        .set(bearer(owner.token));
      expect(missing.status).toBe(404);
      expect(missing.body).toEqual({
        status: 'fail',
        message: `🛑 No document for this ID: ${id}`,
      });

      const malformed = await http()
        .get('/api/v1/organizations/not-an-id')
        .set(bearer(owner.token));
      expect(malformed.status).toBe(400);
      expect(malformed.body.errors[0]).toMatchObject({
        msg: 'Invalid Organization ID Format',
        path: 'id',
        location: 'params',
      });
    });
  });

  describe('update', () => {
    it('updates the sent fields but never the owner', async () => {
      const organization = await createOrganization(owner.token, owner.id);
      const response = await http()
        .patch(`/api/v1/organizations/${organization.id}`)
        .set(bearer(owner.token))
        .send({ tradeName: 'Renamed', status: 'inactive', userId: other.id });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        message: 'Organization updated successfully',
        data: {
          tradeName: 'Renamed',
          status: 'inactive',
          address: '123 Tech Street, Cairo',
          userId: { id: owner.id },
        },
      });

      const empty = await http()
        .patch(`/api/v1/organizations/${organization.id}`)
        .set(bearer(owner.token))
        .send({});
      expect(empty.status).toBe(200);
    });

    it('refuses a taken email and organizations of other users', async () => {
      const organization = await createOrganization(owner.token, owner.id);
      const theirs = await createOrganization(other.token, other.id);

      const taken = await http()
        .patch(`/api/v1/organizations/${organization.id}`)
        .set(bearer(owner.token))
        .send({ email: theirs.email });
      expect(taken.status).toBe(400);
      expect(taken.body.errors[0].msg).toBe(
        'Email already in use by another organization',
      );

      const denied = await http()
        .patch(`/api/v1/organizations/${theirs.id}`)
        .set(bearer(owner.token))
        .send({ tradeName: 'Taken over' });
      expect(denied.status).toBe(403);
      expect(denied.body.message).toBe(
        'Unauthorized to update this organization',
      );
    });
  });

  describe('delete', () => {
    it('soft-deletes the customers and removes the organization', async () => {
      const organization = await createOrganization(admin.token, other.id);
      const customer = await addCustomer(organization.id);

      const response = await http()
        .delete(`/api/v1/organizations/${organization.id}`)
        .set(bearer(other.token));
      expect(response.status).toBe(204);
      expect(response.text).toBe('');

      expect(
        await testApp.dataSource
          .getRepository(Organization)
          .existsBy({ id: organization.id }),
      ).toBe(false);
      const stored = await testApp.dataSource.getRepository(Customer).findOne({
        where: { id: customer.id },
        select: { id: true, status: true, isDeleted: true },
      });
      expect(stored).toMatchObject({ status: 'inactive', isDeleted: true });
    });

    it('answers 409 and changes nothing while other records still use it', async () => {
      const organization = await createOrganization(admin.token, admin.id);
      const customer = await addCustomer(organization.id);
      await testApp.dataSource.query(
        `INSERT INTO loans (id, borrower_type, borrower_organization_id, loan_amount,
           installment_number, interest_rate, start_date)
         VALUES ($1, 'Organization', $2, 1000, 10, 0, now())`,
        [newObjectId(), organization.id],
      );

      const response = await http()
        .delete(`/api/v1/organizations/${organization.id}`)
        .set(bearer(admin.token));
      expect(response.status).toBe(409);
      expect(response.body.status).toBe('fail');

      const stored = await testApp.dataSource.getRepository(Customer).findOne({
        where: { id: customer.id },
        select: { id: true, isDeleted: true },
      });
      expect(stored?.isDeleted).toBe(false);
    });

    it('refuses a CEO deleting an organization owned by someone else', async () => {
      const organization = await createOrganization(owner.token, owner.id);
      const response = await http()
        .delete(`/api/v1/organizations/${organization.id}`)
        .set(bearer(other.token));
      expect(response.status).toBe(403);
      expect(response.body.message).toBe(
        'Unauthorized to delete this organization',
      );
    });
  });
});
