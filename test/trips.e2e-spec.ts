import request from 'supertest';
import { TripProduct } from '../src/modules/accounting/trips/trip-product.entity.js';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { MobileStock } from '../src/modules/inventory/mobile-stocks/mobile-stock.entity.js';
import { StockTransaction } from '../src/modules/inventory/stocks/stock-transaction.entity.js';
import { Stock } from '../src/modules/inventory/stocks/stock.entity.js';
import { Representative } from '../src/modules/organization/representatives/representative.entity.js';
import type { Product } from '../src/modules/product/products/product.entity.js';
import { createProductRow, saveRow, tag } from './utils/catalog.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Trips (e2e)', () => {
  let testApp: TestApp;
  let admin: { user: User; token: string };
  let representativeId: string;
  let rice: Product;
  const http = () => request(testApp.app.getHttpServer());
  const as = (token = admin.token) => ({ Authorization: `Bearer ${token}` });

  const van = () =>
    saveRow(testApp, MobileStock, {
      representative: 'Ali',
      capacity: 100,
      year: 2021,
      name: `Van ${tag()}`,
      brand: 'Toyota',
    });

  const createTrip = async (carId: string, products?: object[]) => {
    const response = await http().post('/api/v1/trips').set(as()).send({
      representative: representativeId,
      car: carId,
      driver: 'Omar',
      location: 'Mansoura',
      products,
    });
    expect(response.status).toBe(201);
    return response.body.data as { id: string; products: { _id: string }[] };
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    admin = await createUser(testApp, { role: 'admin' });
    representativeId = (
      await saveRow(testApp, Representative, {
        userId: admin.user.id,
        region: 'Delta',
        territory: `T-${tag()}`,
      })
    ).id;
    rice = await createProductRow(testApp);
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates a trip with its products and totals, and refuses missing references', async () => {
    const car = await van();
    const response = await http()
      .post('/api/v1/trips')
      .set(as())
      .send({
        representative: representativeId,
        car: car.id,
        driver: 'Omar',
        location: 'Mansoura',
        tripNumber: 7,
        products: [
          { product: rice.id, quantity: '3', price: 20, notes: 'top shelf' },
          { product: rice.id, quantity: 2, price: '5', status: 'loaded' },
        ],
      });

    expect(response.status).toBe(201);
    expect(response.body.message).toBe('Trip created successfully');
    expect(response.body.data).toEqual(
      expect.objectContaining({
        representative: representativeId,
        car: car.id,
        status: 'inprogress',
        tripNumber: expect.any(Number),
        totalProductsValue: 70,
        loadedAt: expect.any(String),
        products: [
          expect.objectContaining({
            product: rice.id,
            quantity: 3,
            total: 60,
            notes: 'top shelf',
            status: 'pending',
            returnedQuantity: 0,
          }),
          expect.objectContaining({ total: 10, status: 'loaded' }),
        ],
      }),
    );

    const missing = await http()
      .post('/api/v1/trips')
      .set(as())
      .send({
        representative: car.id,
        car: car.id,
        driver: 'O',
        location: 'Mansoura',
        products: [{ product: car.id, quantity: 1 }],
      });
    expect(missing.status).toBe(400);
    expect(
      missing.body.errors.map((error: { msg: string }) => error.msg),
    ).toEqual(
      expect.arrayContaining([
        'Driver name must be at least 2 characters',
        'Price is required',
      ]),
    );

    const unknown = await http()
      .post('/api/v1/trips')
      .set(as())
      .send({
        representative: car.id,
        car: representativeId,
        driver: 'Omar',
        location: 'Mansoura',
        products: [{ product: car.id, quantity: 1, price: 1 }],
      });
    expect(unknown.status).toBe(400);
    expect(
      unknown.body.errors.map((error: { msg: string }) => error.msg),
    ).toEqual([
      'Representative not found',
      'Mobile stock not found',
      'Product not found',
    ]);
  });

  it('lists and reads trips with the car inventory', async () => {
    const car = await van();
    const stock = await saveRow(testApp, Stock, {
      productId: rice.id,
      mobileStockId: car.id,
      quantity: 30,
    });
    await saveRow(testApp, StockTransaction, {
      stockId: stock.id,
      position: 0,
      type: 'transfer',
      quantity: 30,
      referenceType: 'StockTransfer',
      date: new Date(),
    });
    const trip = await createTrip(car.id, [
      { product: rice.id, quantity: 1, price: 20 },
    ]);

    const list = await http()
      .get('/api/v1/trips')
      .query({ car: car.id })
      .set(as());
    expect(list.status).toBe(200);
    expect(list.body.message).toBe('Trips fetched successfully');
    expect(list.body.results).toBe(1);
    expect(list.body.data[0]).toEqual(
      expect.objectContaining({
        id: trip.id,
        representative: { _id: representativeId, region: 'Delta' },
        car: expect.objectContaining({
          _id: car.id,
          capacity: 100,
          inventorySummary: expect.objectContaining({
            totalItems: 1,
            totalQuantity: 30,
            totalValue: 600,
            totalRetailValue: 750,
          }),
          capacityUsage: {
            total: 100,
            used: 30,
            available: 70,
            percentage: 30,
          },
        }),
      }),
    );
    expect(list.body.data[0].products[0].product).toEqual(
      expect.objectContaining({ _id: rice.id, name: rice.name }),
    );

    const one = await http().get(`/api/v1/trips/${trip.id}`).set(as());
    expect(one.status).toBe(200);
    expect(one.body.message).toBe('Trip retrieved successfully');
    const { inventory, capacityInfo } = one.body.data.car;
    expect(capacityInfo).toEqual({
      total: 100,
      used: 30,
      available: 70,
      percentage: 30,
    });
    expect(inventory.itemsByStatus.inStock).toHaveLength(1);
    expect(inventory.categoryStats[rice.categoryId]).toEqual({
      count: 1,
      totalQuantity: 30,
      totalValue: 600,
    });
    expect(inventory.transferredProducts[0].transferHistory).toHaveLength(1);
    expect(one.body.data.products[0].product.wholesalePrice).toBe(20);

    const absent = await http().get(`/api/v1/trips/${car.id}`).set(as());
    expect(absent.status).toBe(404);
    expect(absent.body.message).toBe(`🛑 No document for this ID: ${car.id}`);
  });

  it('updates a trip, replacing its products and recomputing the total', async () => {
    const trip = await createTrip((await van()).id, [
      { product: rice.id, quantity: 1, price: 20 },
    ]);
    const response = await http()
      .patch(`/api/v1/trips/${trip.id}`)
      .set(as())
      .send({
        expenseses: '15',
        tripNumber: 1,
        products: [
          { product: rice.id, quantity: 4, price: 5, returnedQuantity: 1 },
        ],
      });

    expect(response.status).toBe(200);
    expect(response.body.message).toBe('Trip updated successfully');
    expect(response.body.data).toEqual(
      expect.objectContaining({
        expenseses: 15,
        totalProductsValue: 20,
        products: [
          expect.objectContaining({
            quantity: 4,
            total: 20,
            returnedQuantity: 1,
          }),
        ],
      }),
    );
    expect(response.body.data.tripNumber).not.toBe(1);
    expect(
      await testApp.dataSource
        .getRepository(TripProduct)
        .countBy({ tripId: trip.id }),
    ).toBe(1);

    const zero = await http()
      .patch(`/api/v1/trips/${trip.id}`)
      .set(as())
      .send({ products: [{ product: rice.id, quantity: 0, price: 1 }] });
    expect(zero.status).toBe(400);
    expect(zero.body.errors[0].msg).toBe('Quantity must be at least 1');
  });

  it('completes a trip once, selling its pending and loaded products', async () => {
    const trip = await createTrip((await van()).id, [
      { product: rice.id, quantity: 1, price: 20 },
      { product: rice.id, quantity: 1, price: 20, status: 'returned' },
    ]);
    const complete = () =>
      http()
        .patch(`/api/v1/trips/complete/${trip.id}`)
        .set(as())
        .send({ expenseses: 40 });

    const response = await complete();
    expect(response.status).toBe(200);
    expect(response.body.message).toBe('Trip completed successfully');
    expect(response.body.data).toEqual(
      expect.objectContaining({
        status: 'completed',
        expenseses: 40,
        completedAt: expect.any(String),
      }),
    );
    expect(
      response.body.data.products.map(
        (line: { status: string }) => line.status,
      ),
    ).toEqual(['sold', 'returned']);

    const again = await complete();
    expect(again.status).toBe(400);
    expect(again.body.message).toBe('🛑 Trip is already completed');
  });

  it('deletes a trip with its products', async () => {
    const trip = await createTrip((await van()).id, [
      { product: rice.id, quantity: 1, price: 20 },
    ]);
    const response = await http().delete(`/api/v1/trips/${trip.id}`).set(as());
    expect(response.status).toBe(204);
    expect(
      await testApp.dataSource
        .getRepository(TripProduct)
        .countBy({ tripId: trip.id }),
    ).toBe(0);

    const again = await http().delete(`/api/v1/trips/${trip.id}`).set(as());
    expect(again.status).toBe(404);
    expect(again.body.message).toBe(`🛑 No trip found with ID: ${trip.id}`);
  });

  it('is for admins and the CEO only', async () => {
    const employee = await createUser(testApp, { role: 'employee' });
    const response = await http().get('/api/v1/trips').set(as(employee.token));
    expect(response.status).toBe(403);
  });
});
