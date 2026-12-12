import request from 'supertest';
import { Trip } from '../src/modules/accounting/trips/trip.entity.js';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { MobileStock } from '../src/modules/inventory/mobile-stocks/mobile-stock.entity.js';
import { Representative } from '../src/modules/organization/representatives/representative.entity.js';
import { createProductRow, saveRow, tag } from './utils/catalog.js';
import { createCustomerRow } from './utils/sales.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Sale orders in trip (e2e)', () => {
  let testApp: TestApp;
  let admin: { user: User; token: string };
  let customerId: string;
  const http = () => request(testApp.app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  const trip = async (status: string) => {
    const representative = await saveRow(testApp, Representative, {
      userId: admin.user.id,
      region: 'Delta',
      territory: `T-${tag()}`,
    });
    const van = await saveRow(testApp, MobileStock, {
      representative: 'Ali',
      capacity: 100,
      year: 2021,
      name: `Van ${tag()}`,
      brand: 'Toyota',
    });
    return saveRow(testApp, Trip, {
      representativeId: representative.id,
      carId: van.id,
      status,
      sales: 100,
    });
  };

  const add = (tripId: string, body: object, token = admin.token) =>
    http()
      .post(`/api/v1/sale-orders-in-trip/${tripId}`)
      .set(as(token))
      .send(body);

  beforeAll(async () => {
    testApp = await createTestApp();
    admin = await createUser(testApp, { role: 'admin' });
    customerId = (await createCustomerRow(testApp)).id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('records a sale on a completed trip and adds it to the trip sales', async () => {
    const completed = await trip('completed');
    const rice = await createProductRow(testApp);
    const response = await add(completed.id, {
      customer: customerId,
      goods: [
        {
          product: rice.id,
          code: 'R1',
          unit: '4',
          wholesalePrice: 25,
          discount: 10,
        },
        { product: rice.id, unit: 2, wholesalePrice: '10' },
      ],
    });

    expect(response.status).toBe(201);
    expect(response.body.message).toBe('Sale order added to trip successfully');
    expect(response.body.data).toEqual(
      expect.objectContaining({
        customer: customerId,
        total: 110,
        orderNumber: expect.any(Number),
        goods: [
          {
            product: rice.id,
            code: 'R1',
            unit: 4,
            wholesalePrice: 25,
            discount: 10,
            total: 90,
          },
          expect.objectContaining({ unit: 2, discount: 0, total: 20 }),
        ],
      }),
    );
    const stored = await testApp.dataSource
      .getRepository(Trip)
      .findOneByOrFail({ id: completed.id });
    expect(stored.sales).toBe(210);

    const read = await http()
      .get(`/api/v1/sale-orders-in-trip/sale/${response.body.data.id}`)
      .set(as(admin.token));
    expect(read.status).toBe(200);
    expect(read.body.data.customer).toEqual(
      expect.objectContaining({ _id: customerId }),
    );
    expect(read.body.data.goods[0].product).toEqual(
      expect.objectContaining({ _id: rice.id, name: rice.name }),
    );

    const list = await http()
      .get('/api/v1/sale-orders-in-trip')
      .set(as(admin.token));
    expect(list.status).toBe(200);
    expect(list.body.message).toBe('Sale orders in trips fetched successfully');
  });

  it('refuses trips still in progress, incomplete goods and missing references', async () => {
    const rice = await createProductRow(testApp);
    const good = { product: rice.id, unit: 1, wholesalePrice: 5 };

    const open = await add((await trip('inprogress')).id, {
      customer: customerId,
      goods: [good],
    });
    expect(open.status).toBe(404);
    expect(open.body.message).toBe('🛑 No completed trip found');

    const completed = await trip('completed');
    const zero = await add(completed.id, {
      customer: customerId,
      goods: [{ ...good, unit: 0 }],
    });
    expect(zero.status).toBe(400);
    expect(zero.body.message).toBe('🛑 Product data is incomplete');

    const invalid = await add(completed.id, {
      customer: customerId,
      goods: [{ ...good, unit: 'many' }],
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.errors[0].msg).toBe('Unit must be a number');

    const unknown = await add(completed.id, {
      customer: '507f1f77bcf86cd799439011',
      goods: [good],
    });
    expect(unknown.status).toBe(400);
    expect(unknown.body.errors).toEqual([
      expect.objectContaining({ path: 'customer', msg: 'Customer not found' }),
    ]);

    const employee = await createUser(testApp, { role: 'employee' });
    expect(
      (
        await add(
          completed.id,
          { customer: customerId, goods: [good] },
          employee.token,
        )
      ).status,
    ).toBe(403);

    const missing = await http()
      .get('/api/v1/sale-orders-in-trip/sale/507f1f77bcf86cd799439011')
      .set(as(admin.token));
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe(
      '🛑 No document for this ID: 507f1f77bcf86cd799439011',
    );
  });
});
