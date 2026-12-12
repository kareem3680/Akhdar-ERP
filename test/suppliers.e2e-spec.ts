import { randomInt } from 'node:crypto';
import request from 'supertest';
import { Supplier } from '../src/modules/inventory/suppliers/supplier.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createOrganizationRow } from './utils/organization.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const phone = () => `010${String(randomInt(0, 1e8)).padStart(8, '0')}`;

describe('Suppliers (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  let userId: string;
  let userName: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  const body = (overrides: Record<string, unknown> = {}) => ({
    name: 'Delta Oils',
    address: '12 Port Said St, Mansoura',
    phone: phone(),
    ...overrides,
  });

  const createSupplier = async (overrides: Record<string, unknown> = {}) => {
    const response = await http()
      .post('/api/v1/suppliers')
      .set(auth())
      .send(body(overrides));
    expect(response.status).toBe(201);
    return response.body.data as {
      id: string;
      email?: string;
      phone: string;
    };
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    const created = await createUser(testApp, { role: 'CEO' });
    token = created.token;
    userId = created.user.id;
    userName = created.user.name;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates a supplier with the legacy shape', async () => {
    const organization = await createOrganizationRow(testApp, userId);
    const data = body({
      email: ' Sales@Delta.Example ',
      organizationId: organization.id,
      contactPerson: { name: 'Omar', email: 'OMAR@delta.example' },
      rating: '4.5',
      createdBy: newObjectId(),
    });
    const response = await http()
      .post('/api/v1/suppliers')
      .set(auth())
      .send(data);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      message: 'Supplier created successfully',
      data: {
        id: expect.any(String),
        name: 'Delta Oils',
        email: 'sales@delta.example',
        address: data.address,
        phone: data.phone,
        organizationId: [organization.id],
        contactPerson: { name: 'Omar', email: 'omar@delta.example' },
        paymentTerms: 'net-30',
        currency: 'EGP',
        rating: 4.5,
        status: 'active',
        createdBy: userId,
        contactInfo: {
          name: 'Delta Oils',
          email: 'sales@delta.example',
          phone: data.phone,
          address: data.address,
          contactPerson: { name: 'Omar', email: 'omar@delta.example' },
        },
        organizationsCount: 1,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
  });

  it('answers the legacy validation and duplicate errors', async () => {
    const invalid = await http()
      .post('/api/v1/suppliers')
      .set(auth())
      .send({ phone: '12', rating: 9, organizationId: ['x'] });
    expect(invalid.status).toBe(400);
    expect(
      (invalid.body.errors as { msg: string }[]).map((error) => error.msg),
    ).toEqual(
      expect.arrayContaining([
        'Supplier name is required',
        'Address is required',
        'Please provide a valid phone number',
        'Rating must be between 1 and 5',
        'Invalid organization ID format',
      ]),
    );

    const existing = await createSupplier({
      email: `s${randomInt(1e9)}@example.com`,
    });
    const sameEmail = await http()
      .post('/api/v1/suppliers')
      .set(auth())
      .send(body({ email: existing.email }));
    expect(sameEmail.status).toBe(400);
    expect(sameEmail.body.message).toBe('🛑 Email already exists');

    const samePhone = await http()
      .post('/api/v1/suppliers')
      .set(auth())
      .send(body({ phone: existing.phone }));
    expect(samePhone.status).toBe(400);
    expect(samePhone.body.message).toBe('🛑 Phone number already exists');

    const unknownOrganization = await http()
      .post('/api/v1/suppliers')
      .set(auth())
      .send(body({ organizationId: [newObjectId()] }));
    expect(unknownOrganization.status).toBe(400);
    expect(unknownOrganization.body.errors[0].msg).toBe(
      'Organization not found',
    );
  });

  it('keeps the phone of a soft-deleted supplier reserved, like the legacy index', async () => {
    const removed = await createSupplier();
    await http()
      .patch(`/api/v1/suppliers/soft-delete/${removed.id}`)
      .set(auth())
      .expect(200);
    const reuse = await http()
      .post('/api/v1/suppliers')
      .set(auth())
      .send(body({ phone: removed.phone }));
    expect(reuse.status).toBe(400);
    expect(reuse.body.message).toBe('🛑 Phone number already exists');
  });

  it('lists and reads suppliers with their organizations and creator', async () => {
    const organization = await createOrganizationRow(testApp, userId);
    const inside = await createSupplier({ organizationId: [organization.id] });
    await createSupplier();

    const byOrganization = await http()
      .get(`/api/v1/suppliers/organizations/${organization.id}`)
      .set(auth());
    expect(byOrganization.status).toBe(200);
    expect(byOrganization.body).toMatchObject({
      message: 'Organization suppliers fetched successfully',
      results: 1,
    });
    expect(byOrganization.body.data[0]).toMatchObject({
      id: inside.id,
      organizationId: [
        { _id: organization.id, tradeName: organization.tradeName },
      ],
      createdBy: { _id: userId, name: userName },
      organizationsCount: 1,
    });

    const all = await http().get('/api/v1/suppliers').set(auth());
    expect(all.status).toBe(200);
    expect(all.body.message).toBe('Suppliers fetched successfully');

    const read = await http().get(`/api/v1/suppliers/${inside.id}`).set(auth());
    expect(read.status).toBe(200);
    expect(read.body.data.createdBy).toEqual({
      _id: userId,
      name: userName,
      email: expect.any(String),
    });

    const missing = newObjectId();
    const notFound = await http()
      .get(`/api/v1/suppliers/${missing}`)
      .set(auth());
    expect(notFound.status).toBe(404);
    expect(notFound.body.message).toBe(
      `🛑 No document for this ID: ${missing}`,
    );
  });

  it('updates fields, replaces the contact and refuses taken values', async () => {
    const other = await createSupplier();
    const supplier = await createSupplier({
      contactPerson: { name: 'Omar', position: 'Sales' },
    });

    const updated = await http()
      .patch(`/api/v1/suppliers/${supplier.id}`)
      .set(auth())
      .send({
        status: 'suspended',
        contactPerson: { name: 'Mona' },
        isDeleted: true,
      });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      message: 'Supplier updated successfully',
      data: { status: 'suspended', contactPerson: { name: 'Mona' } },
    });
    expect(updated.body.data.contactPerson).not.toHaveProperty('position');
    const stored = await testApp.dataSource.getRepository(Supplier).findOne({
      where: { id: supplier.id },
      select: { id: true, isDeleted: true },
    });
    expect(stored?.isDeleted).toBe(false);

    const samePhone = await http()
      .patch(`/api/v1/suppliers/${supplier.id}`)
      .set(auth())
      .send({ phone: supplier.phone });
    expect(samePhone.status).toBe(200);

    const taken = await http()
      .patch(`/api/v1/suppliers/${supplier.id}`)
      .set(auth())
      .send({ phone: other.phone });
    expect(taken.status).toBe(400);
    expect(taken.body.message).toBe('🛑 Phone number already exists');

    const invalid = await http()
      .patch(`/api/v1/suppliers/${supplier.id}`)
      .set(auth())
      .send({ status: 'closed' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.errors[0].msg).toBe('Invalid status');

    const missing = newObjectId();
    const notFound = await http()
      .patch(`/api/v1/suppliers/${missing}`)
      .set(auth())
      .send({ name: 'Nobody' });
    expect(notFound.status).toBe(404);
    expect(notFound.body.message).toBe(
      `🛑 No supplier found with ID: ${missing}`,
    );
  });

  it('soft-deletes, deletes and links organizations', async () => {
    const supplier = await createSupplier();
    const organization = await createOrganizationRow(testApp, userId);
    const link = `/api/v1/suppliers/${supplier.id}/organizations/${organization.id}`;

    const added = await http().patch(link).set(auth());
    expect(added.status).toBe(200);
    expect(added.body).toMatchObject({
      message: 'Organization added to supplier successfully',
      data: { organizationId: [organization.id], organizationsCount: 1 },
    });
    const twice = await http().patch(link).set(auth());
    expect(twice.status).toBe(400);
    expect(twice.body.message).toBe(
      '🛑 Organization already exists for this supplier',
    );

    const soft = await http()
      .patch(`/api/v1/suppliers/soft-delete/${supplier.id}`)
      .set(auth());
    expect(soft.status).toBe(200);
    expect(soft.body.message).toBe('Supplier soft deleted successfully');
    const gone = await http()
      .delete(`/api/v1/suppliers/${supplier.id}`)
      .set(auth());
    expect(gone.status).toBe(404);

    const other = await createSupplier();
    const deleted = await http()
      .delete(`/api/v1/suppliers/${other.id}`)
      .set(auth());
    expect(deleted.status).toBe(204);
    expect(
      await testApp.dataSource
        .getRepository(Supplier)
        .existsBy({ id: other.id }),
    ).toBe(false);
  });
});
