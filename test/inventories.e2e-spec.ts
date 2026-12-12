import request from 'supertest';
import { Inventory } from '../src/modules/inventory/inventories/inventory.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createOrganizationRow } from './utils/organization.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

describe('Inventories (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  let userId: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  const createInventory = async (body: Record<string, unknown> = {}) => {
    const response = await http()
      .post('/api/v1/inventories')
      .set(auth())
      .send({
        name: 'Main Store',
        location: 'Mansoura',
        capacity: 500,
        ...body,
      });
    expect(response.status).toBe(201);
    return response.body.data as { id: string };
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    const created = await createUser(testApp, { role: 'admin' });
    token = created.token;
    userId = created.user.id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates an inventory with the legacy defaults', async () => {
    const organization = await createOrganizationRow(testApp, userId);
    const response = await http().post('/api/v1/inventories').set(auth()).send({
      name: '  Main Store ',
      location: 'Mansoura',
      capacity: '500',
      organizationId: organization.id,
      managerId: userId,
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      message: 'Inventory created successfully',
      data: {
        id: expect.any(String),
        name: 'Main Store',
        avatar: '',
        location: 'Mansoura',
        capacity: 500,
        currentCapacity: 500,
        organizationId: organization.id,
        description: '',
        status: 'active',
        managerId: userId,
        isActive: true,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
  });

  it('stores an uploaded avatar', async () => {
    const response = await http()
      .post('/api/v1/inventories')
      .set(auth())
      .field('name', 'Branch Store')
      .field('location', 'Cairo')
      .field('capacity', '100')
      .field('isActive', 'false')
      .attach('avatar', PNG, 'store.png');
    expect(response.status).toBe(201);
    expect(response.body.data.isActive).toBe(false);
    expect(
      testApp.images.images.get(response.body.data.avatar as string)?.folder,
    ).toBe('ERP/users');
  });

  it('answers the legacy validation errors', async () => {
    const invalid = await http()
      .post('/api/v1/inventories')
      .set(auth())
      .send({ capacity: 0, status: 'closed', contactPhone: 'abc' });
    expect(invalid.status).toBe(400);
    expect(
      (invalid.body.errors as { msg: string }[]).map((error) => error.msg),
    ).toEqual(
      expect.arrayContaining([
        'Inventory name is required',
        'Location is required',
        'Capacity must be at least 1',
        'Invalid status',
        'Please provide a valid phone number',
      ]),
    );

    const unknown = await http().post('/api/v1/inventories').set(auth()).send({
      name: 'Store',
      location: 'Cairo',
      capacity: 10,
      organizationId: newObjectId(),
      managerId: newObjectId(),
    });
    expect(unknown.status).toBe(400);
    expect(
      (unknown.body.errors as { msg: string }[]).map((error) => error.msg),
    ).toEqual(['Organization not found', 'Manager not found']);
  });

  it('lists with ids and reads one with its references populated', async () => {
    const organization = await createOrganizationRow(testApp, userId);
    const inventory = await createInventory({
      organizationId: organization.id,
      managerId: userId,
    });

    const list = await http()
      .get('/api/v1/inventories')
      .query({ organizationId: organization.id })
      .set(auth());
    expect(list.status).toBe(200);
    expect(list.body).toMatchObject({
      message: 'Inventories fetched successfully',
      results: 1,
      data: [{ id: inventory.id, organizationId: organization.id }],
    });

    const read = await http()
      .get(`/api/v1/inventories/${inventory.id}`)
      .set(auth());
    expect(read.status).toBe(200);
    expect(read.body.data).toMatchObject({
      organizationId: {
        _id: organization.id,
        tradeName: organization.tradeName,
      },
      managerId: {
        _id: userId,
        name: expect.any(String),
        email: expect.any(String),
      },
    });

    const missing = newObjectId();
    const notFound = await http()
      .get(`/api/v1/inventories/${missing}`)
      .set(auth());
    expect(notFound.status).toBe(404);
    expect(notFound.body.message).toBe(
      `🛑 No document for this ID: ${missing}`,
    );
  });

  it('updates and deletes', async () => {
    const inventory = await createInventory();
    const updated = await http()
      .patch(`/api/v1/inventories/${inventory.id}`)
      .set(auth())
      .send({ status: 'maintenance', description: 'Cold room', capacity: 800 });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      message: 'Inventory updated successfully',
      data: { status: 'maintenance', description: 'Cold room', capacity: 800 },
    });

    const missing = newObjectId();
    const notFound = await http()
      .patch(`/api/v1/inventories/${missing}`)
      .set(auth())
      .send({ name: 'Nothing' });
    expect(notFound.status).toBe(404);
    expect(notFound.body.message).toBe(
      `🛑 No inventory found with ID: ${missing}`,
    );

    const deleted = await http()
      .delete(`/api/v1/inventories/${inventory.id}`)
      .set(auth());
    expect(deleted.status).toBe(204);
    expect(
      await testApp.dataSource
        .getRepository(Inventory)
        .existsBy({ id: inventory.id }),
    ).toBe(false);

    const again = await http()
      .delete(`/api/v1/inventories/${inventory.id}`)
      .set(auth());
    expect(again.status).toBe(404);
  });
});
