import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { JournalEntry } from '../src/modules/accounting/journal-entries/journal-entry.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import { MobileStock } from '../src/modules/inventory/mobile-stocks/mobile-stock.entity.js';
import { Stock } from '../src/modules/inventory/stocks/stock.entity.js';
import { Category } from '../src/modules/product/categories/category.entity.js';
import { Product } from '../src/modules/product/products/product.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const tag = () => randomBytes(5).toString('hex');

describe('Mobile stocks (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  let userId: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  const save = <T extends object>(
    entity: new () => T,
    values: Partial<T>,
  ): Promise<T> => {
    const repository = testApp.dataSource.getRepository(entity);
    return repository.save(repository.create(values as T));
  };

  const body = {
    representative: 'Ali',
    capacity: 100,
    name: 'Van 1',
    year: 2021,
    brand: 'Toyota',
  };

  const createMobileStock = async (overrides = {}) => {
    const response = await http()
      .post('/api/v1/mobile-stocks')
      .set(auth())
      .send({ ...body, ...overrides });
    expect(response.status).toBe(201);
    return response.body.data as { id: string };
  };

  const product = async (name: string, wholesalePrice: number) => {
    const category = await save(Category, { category: `Cat ${tag()}` });
    return save(Product, {
      name,
      code: `P-${tag()}`,
      wholesalePrice,
      retailPrice: wholesalePrice + 5,
      tax: 0,
      categoryId: category.id,
    });
  };

  const load = async (
    mobileStockId: string,
    name: string,
    quantity: number,
    price = 10,
  ) =>
    save(Stock, {
      productId: (await product(name, price)).id,
      mobileStockId,
      quantity,
      minQuantity: 5,
      status:
        quantity === 0
          ? 'out-of-stock'
          : quantity <= 5
            ? 'low-stock'
            : 'in-stock',
    });

  beforeAll(async () => {
    testApp = await createTestApp();
    const created = await createUser(testApp, { role: 'admin' });
    token = created.token;
    userId = created.user.id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates a mobile stock and records the journal entry when accounting is set up', async () => {
    const before = await testApp.dataSource.getRepository(JournalEntry).count();
    const withoutAccounts = await http()
      .post('/api/v1/mobile-stocks')
      .set(auth())
      .send(body);
    expect(withoutAccounts.status).toBe(201);
    expect(withoutAccounts.body).toEqual({
      message: 'Mobile stock created successfully',
      data: {
        id: expect.any(String),
        ...body,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
    expect(await testApp.dataSource.getRepository(JournalEntry).count()).toBe(
      before,
    );

    await save(Journal, {
      name: 'Mobile',
      journalType: 'mobile-stock-transfer',
      code: `J-${tag()}`,
    });
    for (const name of ['mobile-stock', 'inventory-stock']) {
      await save(Account, { name, code: `A-${tag()}`, type: 'asset' });
    }
    await createMobileStock({ name: 'Van 2' });
    const entries = await testApp.dataSource
      .getRepository(JournalEntry)
      .find({ relations: { lines: true } });
    expect(entries).toHaveLength(before + 1);
    expect(entries.at(-1)?.lines).toHaveLength(2);
    expect(entries.at(-1)?.lines?.[0]?.description).toBe(
      'Mobile stock created (Van 2)',
    );
  });

  it('answers the legacy validation errors', async () => {
    const response = await http()
      .post('/api/v1/mobile-stocks')
      .set(auth())
      .send({ capacity: 'many', year: 1999, name: 'V' });
    expect(response.status).toBe(400);
    expect(
      (response.body.errors as { msg: string }[]).map((error) => error.msg),
    ).toEqual(
      expect.arrayContaining([
        'Representative is required',
        'Capacity must be a number',
        'Name must be at least 2 characters',
        'year must be at least 2000',
        'brand is required',
      ]),
    );
  });

  it('lists mobile stocks with what they hold and reads one in detail', async () => {
    const van = await createMobileStock({ capacity: 50 });
    await load(van.id, 'Rice', 20, 10);
    await load(van.id, 'Beans', 4, 5);
    await load(van.id, 'Empty', 0);

    const list = await http()
      .get('/api/v1/mobile-stocks')
      .query({ limit: 100 })
      .set(auth());
    expect(list.status).toBe(200);
    const item = (list.body.data as { id: string }[]).find(
      (entry) => entry.id === van.id,
    );
    expect(item).toMatchObject({
      inventorySummary: {
        totalItems: 2,
        totalQuantity: 24,
        totalValue: 220,
        lowStockCount: 1,
        outOfStockCount: 0,
      },
      topProducts: [
        { product: { name: 'Rice' }, quantity: 20, status: 'in-stock' },
        { product: { name: 'Beans' }, quantity: 4, status: 'low-stock' },
      ],
      capacityUsage: { used: 24, available: 26, percentage: 48 },
    });

    const read = await http()
      .get(`/api/v1/mobile-stocks/${van.id}`)
      .set(auth());
    expect(read.status).toBe(200);
    expect(
      read.body.data.inventory.items.map(
        (entry: { product: { name: string } }) => entry.product.name,
      ),
    ).toEqual(['Beans', 'Rice']);
    expect(read.body.data.inventory.statistics).toEqual({
      totalItems: 2,
      totalQuantity: 24,
      totalValue: 220,
      lowStockCount: 1,
      outOfStockCount: 0,
      inStockCount: 1,
      overstockCount: 0,
    });
    expect(read.body.data.inventory.capacityInfo).toEqual({
      total: 50,
      used: 24,
      available: 26,
      percentage: 48,
    });

    const missing = newObjectId();
    const notFound = await http()
      .get(`/api/v1/mobile-stocks/${missing}`)
      .set(auth());
    expect(notFound.status).toBe(404);
    expect(notFound.body.message).toBe(
      `🛑 No mobile stock found with ID: ${missing}`,
    );
  });

  it('refuses a capacity below what it holds', async () => {
    const van = await createMobileStock();
    await load(van.id, 'Rice', 30);
    const tooSmall = await http()
      .patch(`/api/v1/mobile-stocks/${van.id}`)
      .set(auth())
      .send({ capacity: 20 });
    expect(tooSmall.status).toBe(400);
    expect(tooSmall.body.message).toBe(
      '🛑 Cannot reduce capacity below current usage (30 units)',
    );

    const updated = await http()
      .patch(`/api/v1/mobile-stocks/${van.id}`)
      .set(auth())
      .send({ capacity: 30, brand: 'Nissan' });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      message: 'Mobile stock updated successfully',
      data: { capacity: 30, brand: 'Nissan' },
    });
  });

  it('deletes only an empty mobile stock that is not on an active trip', async () => {
    const loaded = await createMobileStock();
    await load(loaded.id, 'Rice', 3);
    const holding = await http()
      .delete(`/api/v1/mobile-stocks/${loaded.id}`)
      .set(auth());
    expect(holding.status).toBe(400);
    expect(holding.body.message).toBe(
      '🛑 Cannot delete mobile stock that contains inventory. Please transfer or clear stock first.',
    );

    const onTrip = await createMobileStock();
    const representativeId = newObjectId();
    await testApp.dataSource.query(
      `INSERT INTO representatives (id, user_id, region, territory) VALUES ($1, $2, 'Delta', 'Mansoura')`,
      [representativeId, userId],
    );
    await testApp.dataSource.query(
      `INSERT INTO trips (id, representative_id, car_id) VALUES ($1, $2, $3)`,
      [newObjectId(), representativeId, onTrip.id],
    );
    const active = await http()
      .delete(`/api/v1/mobile-stocks/${onTrip.id}`)
      .set(auth());
    expect(active.status).toBe(400);
    expect(active.body.message).toBe(
      '🛑 Cannot delete mobile stock used in active trips',
    );

    const empty = await createMobileStock();
    await load(empty.id, 'Gone', 0);
    const deleted = await http()
      .delete(`/api/v1/mobile-stocks/${empty.id}`)
      .set(auth());
    expect(deleted.status).toBe(204);
    expect(
      await testApp.dataSource
        .getRepository(MobileStock)
        .existsBy({ id: empty.id }),
    ).toBe(false);

    const again = await http()
      .delete(`/api/v1/mobile-stocks/${empty.id}`)
      .set(auth());
    expect(again.status).toBe(404);
    expect(again.body.message).toBe(
      `🛑 Mobile stock not found with ID: ${empty.id}`,
    );
  });
});
