import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { JournalEntry } from '../src/modules/accounting/journal-entries/journal-entry.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { Inventory } from '../src/modules/inventory/inventories/inventory.entity.js';
import { MobileStock } from '../src/modules/inventory/mobile-stocks/mobile-stock.entity.js';
import { StockTransaction } from '../src/modules/inventory/stocks/stock-transaction.entity.js';
import { Stock } from '../src/modules/inventory/stocks/stock.entity.js';
import { Category } from '../src/modules/product/categories/category.entity.js';
import { Product } from '../src/modules/product/products/product.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const tag = () => randomBytes(5).toString('hex');

describe('Stock transfers (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  let user: User;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  const save = <T extends object>(entity: new () => T, values: Partial<T>) => {
    const repository = testApp.dataSource.getRepository(entity);
    return repository.save(repository.create(values as T));
  };

  const inventory = (name: string, capacity = 100) =>
    save(Inventory, { name, location: `${name} street`, capacity });

  const mobileStock = () =>
    save(MobileStock, {
      representative: 'Ali',
      capacity: 50,
      name: `Van ${tag()}`,
      year: 2022,
      brand: 'Kia',
    });

  const product = async () => {
    const category = await save(Category, { category: `Cat ${tag()}` });
    return save(Product, {
      name: `Rice ${tag()}`,
      code: `R-${tag()}`,
      wholesalePrice: 20,
      retailPrice: 25,
      tax: 0,
      categoryId: category.id,
    });
  };

  const stock = (
    location: { inventoryId: string } | { mobileStockId: string },
    productId: string,
    quantity: number,
  ) => save(Stock, { ...location, productId, quantity, status: 'in-stock' });

  const stockOf = (
    where: { inventoryId: string } | { mobileStockId: string },
    productId: string,
  ) =>
    testApp.dataSource.getRepository(Stock).findOne({
      where: { ...where, productId },
      relations: { transactions: true },
    });

  const capacityOf = async (id: string) =>
    (await testApp.dataSource.getRepository(Inventory).findOneByOrFail({ id }))
      .capacity;

  const transfer = (body: Record<string, unknown>) =>
    http().post('/api/v1/stock-transfers').set(auth()).send(body);

  beforeAll(async () => {
    testApp = await createTestApp();
    ({ user, token } = await createUser(testApp, { role: 'CEO' }));
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('moves units between inventories, their capacities and the stock history', async () => {
    const main = await inventory('Main', 100);
    const branch = await inventory('Branch', 100);
    const rice = await product();
    await stock({ inventoryId: main.id }, rice.id, 40);

    const response = await transfer({
      from: main.id,
      to: branch.id,
      products: [{ productId: rice.id, unit: '15' }],
      notes: 'Weekly refill',
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      message: 'Stock transfer completed successfully',
      data: {
        transfer: {
          id: expect.any(String),
          reference: expect.stringMatching(/^TR-\d+-\d+$/),
          status: 'delivered',
          from: main.id,
          to: branch.id,
          products: [
            { productId: rice.id, unit: 15, name: rice.name, code: rice.code },
          ],
          shippingCost: 0,
          notes: 'Weekly refill',
          createdBy: user.id,
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
          canShip: false,
          canDeliver: false,
        },
        verification: {
          status: 'completed',
          stocksUpdated: 2,
          destinationId: branch.id,
          timestamp: expect.any(String),
        },
      },
    });
    const id = response.body.data.transfer.id as string;

    const source = await stockOf({ inventoryId: main.id }, rice.id);
    const destination = await stockOf({ inventoryId: branch.id }, rice.id);
    expect(source?.quantity).toBe(25);
    expect(destination).toMatchObject({
      quantity: 15,
      status: 'in-stock',
      lastUpdatedById: user.id,
    });
    expect(source?.transactions).toEqual([
      expect.objectContaining({
        type: 'transfer',
        quantity: -15,
        referenceId: id,
        referenceType: 'StockTransfer',
        notes: 'Transfer to Branch',
        performedById: user.id,
      }),
    ]);
    expect(destination?.transactions).toEqual([
      expect.objectContaining({
        quantity: 15,
        referenceId: id,
        notes: 'Transfer from Main',
      }),
    ]);
    expect(await capacityOf(main.id)).toBe(115);
    expect(await capacityOf(branch.id)).toBe(85);
  });

  it('adds to a mobile stock without touching any destination capacity', async () => {
    const main = await inventory('Depot', 100);
    const van = await mobileStock();
    const rice = await product();
    await stock({ inventoryId: main.id }, rice.id, 10);
    await stock({ mobileStockId: van.id }, rice.id, 2);

    const response = await transfer({
      from: main.id,
      toMobileStock: van.id,
      products: [{ productId: rice.id, unit: 4 }],
    });

    expect(response.status).toBe(201);
    expect(response.body.data.transfer).toMatchObject({
      from: main.id,
      toMobileStock: van.id,
    });
    expect(response.body.data.transfer).not.toHaveProperty('to');
    const held = await stockOf({ mobileStockId: van.id }, rice.id);
    expect(held?.quantity).toBe(6);
    expect(held?.transactions).toHaveLength(1);
    expect(await capacityOf(main.id)).toBe(104);
  });

  it('answers the legacy validation errors', async () => {
    const response = await transfer({
      from: 'nope',
      to: 'x',
      toMobileStock: 'y',
      products: [{ productId: '', unit: 0 }],
      shippingCost: -1,
      notes: 'n'.repeat(501),
    });
    expect(response.status).toBe(400);
    expect(
      (response.body.errors as { msg: string; path: string }[]).map(
        ({ msg, path }) => [path, msg],
      ),
    ).toEqual(
      expect.arrayContaining([
        ['from', 'Invalid source inventory ID'],
        ['to', 'Invalid destination inventory ID'],
        ['toMobileStock', 'Invalid destination mobile stock ID'],
        ['products[0].productId', 'Product ID is required'],
        ['products[0].unit', 'Unit must be at least 1'],
        ['shippingCost', 'Shipping cost cannot be negative'],
        ['notes', 'Notes cannot exceed 500 characters'],
      ]),
    );

    const empty = await transfer({ products: [] });
    expect(
      (empty.body.errors as { msg: string }[]).map(({ msg }) => msg),
    ).toEqual(
      expect.arrayContaining([
        'Source inventory is required',
        'At least one product is required',
      ]),
    );
  });

  it('refuses a missing, doubled or identical destination and unknown locations', async () => {
    const main = await inventory('North', 100);
    const products = [{ productId: newObjectId(), unit: 1 }];

    const none = await transfer({ from: main.id, products });
    expect(none.status).toBe(400);
    expect(none.body.message).toBe(
      '🛑 Destination must be either inventory or mobile stock',
    );

    const both = await transfer({
      from: main.id,
      to: newObjectId(),
      toMobileStock: newObjectId(),
      products,
    });
    expect(both.body.message).toBe(
      '🛑 Destination must be either inventory or mobile stock',
    );

    const same = await transfer({ from: main.id, to: main.id, products });
    expect(same.status).toBe(400);
    expect(same.body.message).toBe(
      '🛑 Source and destination cannot be the same',
    );

    const noInventory = await transfer({
      from: main.id,
      to: newObjectId(),
      products,
    });
    expect(noInventory.status).toBe(404);
    expect(noInventory.body.message).toBe('🛑 Destination inventory not found');

    const noVan = await transfer({
      from: main.id,
      toMobileStock: newObjectId(),
      products,
    });
    expect(noVan.status).toBe(404);
    expect(noVan.body.message).toBe('🛑 Destination mobile stock not found');

    const noSource = await transfer({
      from: newObjectId(),
      to: main.id,
      products,
    });
    expect(noSource.status).toBe(404);
    expect(noSource.body.message).toBe('🛑 Source inventory not found');
  });

  it('moves nothing when any product is refused', async () => {
    const main = await inventory('East', 100);
    const branch = await inventory('West', 100);
    const rice = await product();
    const sugar = await product();
    await stock({ inventoryId: main.id }, rice.id, 10);
    await stock({ inventoryId: main.id }, sugar.id, 3);

    const missing = newObjectId();
    const notStocked = await transfer({
      from: main.id,
      to: branch.id,
      products: [
        { productId: rice.id, unit: 5 },
        { productId: missing, unit: 1 },
      ],
    });
    expect(notStocked.status).toBe(404);
    expect(notStocked.body.message).toBe(
      `🛑 Product not found in source inventory: ${missing}`,
    );

    const short = await transfer({
      from: main.id,
      to: branch.id,
      products: [
        { productId: rice.id, unit: 5 },
        { productId: sugar.id, unit: 4 },
      ],
    });
    expect(short.status).toBe(400);
    expect(short.body.message).toBe(
      `🛑 Insufficient stock for product: ${sugar.id}`,
    );

    const repeated = await transfer({
      from: main.id,
      to: branch.id,
      products: [
        { productId: rice.id, unit: 6 },
        { productId: rice.id, unit: 6 },
      ],
    });
    expect(repeated.status).toBe(400);
    expect(repeated.body.message).toBe(
      `🛑 Insufficient stock for product: ${rice.id}`,
    );

    expect((await stockOf({ inventoryId: main.id }, rice.id))?.quantity).toBe(
      10,
    );
    expect(await stockOf({ inventoryId: branch.id }, rice.id)).toBeNull();
    expect(await capacityOf(main.id)).toBe(100);
    expect(await capacityOf(branch.id)).toBe(100);
    expect(
      await testApp.dataSource
        .getRepository(StockTransaction)
        .countBy({ referenceType: 'StockTransfer', notes: 'Transfer to West' }),
    ).toBe(0);
  });

  it('refuses more units than the destination inventory has room for, in total', async () => {
    const main = await inventory('Big', 100);
    const small = await inventory('Small', 8);
    const rice = await product();
    const sugar = await product();
    await stock({ inventoryId: main.id }, rice.id, 10);
    await stock({ inventoryId: main.id }, sugar.id, 10);

    const response = await transfer({
      from: main.id,
      to: small.id,
      products: [
        { productId: rice.id, unit: 5 },
        { productId: sugar.id, unit: 5 },
      ],
    });
    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      '🛑 Insufficient capacity in destination inventory',
    );
    expect(await capacityOf(small.id)).toBe(8);
  });

  it('never overdraws a stock under concurrent transfers', async () => {
    const main = await inventory('Hub', 100);
    const left = await inventory('Left', 100);
    const right = await inventory('Right', 100);
    const rice = await product();
    await stock({ inventoryId: main.id }, rice.id, 10);

    const responses = await Promise.all(
      [left, right].map((destination) =>
        transfer({
          from: main.id,
          to: destination.id,
          products: [{ productId: rice.id, unit: 7 }],
        }),
      ),
    );
    expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual(
      [201, 400],
    );
    expect((await stockOf({ inventoryId: main.id }, rice.id))?.quantity).toBe(
      3,
    );
    expect(await capacityOf(main.id)).toBe(107);
  });

  it('records the shipping cost when accounting is set up', async () => {
    const main = await inventory('Ship from', 100);
    const branch = await inventory('Ship to', 100);
    const rice = await product();
    await stock({ inventoryId: main.id }, rice.id, 10);
    const entries = testApp.dataSource.getRepository(JournalEntry);
    const before = await entries.count();

    const unconfigured = await transfer({
      from: main.id,
      to: branch.id,
      products: [{ productId: rice.id, unit: 1 }],
      shippingCost: 30,
    });
    expect(unconfigured.status).toBe(201);
    expect(await entries.count()).toBe(before);

    await save(Journal, {
      name: 'Expenses',
      journalType: 'expenses',
      code: `J-${tag()}`,
    });
    await save(Account, {
      name: 'shipping',
      code: `A-${tag()}`,
      type: 'expense',
    });
    await save(Account, {
      name: 'cash/bank',
      code: `A-${tag()}`,
      type: 'asset',
    });
    const configured = await transfer({
      from: main.id,
      to: branch.id,
      products: [{ productId: rice.id, unit: 1 }],
      shippingCost: '30',
    });
    expect(configured.status).toBe(201);
    expect(configured.body.data.transfer.shippingCost).toBe(30);
    const posted = await entries.find({
      relations: { lines: true },
      order: { createdAt: 'ASC' },
    });
    expect(posted).toHaveLength(before + 1);
    expect(
      [...(posted.at(-1)?.lines ?? [])]
        .sort((a, b) => a.position - b.position)
        .map(({ description, debit, credit }) => ({
          description,
          debit,
          credit,
        })),
    ).toEqual([
      {
        description: `Shipping cost for transfer ${configured.body.data.transfer.reference}`,
        debit: 30,
        credit: 0,
      },
      {
        description: `Payment for shipping transfer ${configured.body.data.transfer.reference}`,
        debit: 0,
        credit: 30,
      },
    ]);
  });

  it('lists transfers populated and filtered as legacy intended', async () => {
    const main = await inventory('List from', 100);
    const branch = await inventory('List to', 100);
    const van = await mobileStock();
    const rice = await product();
    await stock({ inventoryId: main.id }, rice.id, 20);
    const toBranch = await transfer({
      from: main.id,
      to: branch.id,
      products: [{ productId: rice.id, unit: 2 }],
    });
    const toVan = await transfer({
      from: main.id,
      toMobileStock: van.id,
      products: [{ productId: rice.id, unit: 3 }],
    });
    const branchId = toBranch.body.data.transfer.id as string;
    const vanId = toVan.body.data.transfer.id as string;

    const list = await http()
      .get('/api/v1/stock-transfers')
      .query({ from: main.id })
      .set(auth());
    expect(list.status).toBe(200);
    expect(list.body).toMatchObject({
      message: 'Stock transfers fetched successfully',
      results: 2,
      paginationResult: { currentPage: 1, limit: 10, totalDocs: 2 },
    });
    expect(list.body.data.map(({ id }: { id: string }) => id)).toEqual([
      vanId,
      branchId,
    ]);
    expect(list.body.data[1]).toMatchObject({
      from: { _id: main.id, name: 'List from', location: 'List from street' },
      to: { _id: branch.id, name: 'List to', location: 'List to street' },
      createdBy: { _id: user.id, name: user.name, email: user.email },
      products: [
        {
          productId: { _id: rice.id, name: rice.name, code: rice.code },
          unit: 2,
        },
      ],
    });
    expect(list.body.data[0].toMobileStock).toEqual({
      _id: van.id,
      name: van.name,
    });

    const ids = async (query: Record<string, string>) =>
      (
        await http()
          .get('/api/v1/stock-transfers')
          .query({ from: main.id, ...query })
          .set(auth())
      ).body.data.map(({ id }: { id: string }) => id);
    expect(await ids({ destinationType: 'inventory' })).toEqual([branchId]);
    expect(await ids({ destinationType: 'mobile-stock' })).toEqual([vanId]);
    expect(await ids({ to: branch.id })).toEqual([branchId]);
    expect(await ids({ toMobileStock: van.id })).toEqual([vanId]);
    expect(
      await ids({
        reference: (toVan.body.data.transfer.reference as string).slice(0, -1),
      }),
    ).toContain(vanId);
    expect(await ids({ startDate: '2999-01-01' })).toEqual([]);
    expect(await ids({ status: 'draft' })).toEqual([]);

    const badDate = await http()
      .get('/api/v1/stock-transfers')
      .query({ endDate: 'soon' })
      .set(auth());
    expect(badDate.status).toBe(400);
  });

  it('shows a transfer document with product prices', async () => {
    const main = await inventory('Doc from', 100);
    const branch = await inventory('Doc to', 100);
    const rice = await product();
    await stock({ inventoryId: main.id }, rice.id, 5);
    const created = await transfer({
      from: main.id,
      to: branch.id,
      products: [{ productId: rice.id, unit: 1 }],
    });
    const id = created.body.data.transfer.id as string;

    const document = await http()
      .get(`/api/v1/stock-transfers/document/${id}`)
      .set(auth());
    expect(document.status).toBe(200);
    expect(document.body.message).toBe(
      'Transfer document retrieved successfully',
    );
    expect(document.body.data.products).toEqual([
      {
        productId: {
          _id: rice.id,
          name: rice.name,
          code: rice.code,
          wholesalePrice: 20,
          retailPrice: 25,
        },
        unit: 1,
        name: rice.name,
        code: rice.code,
      },
    ]);

    const unknown = newObjectId();
    const missing = await http()
      .get(`/api/v1/stock-transfers/document/${unknown}`)
      .set(auth());
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe(
      `🛑 No transfer found with ID: ${unknown}`,
    );

    const invalid = await http()
      .get('/api/v1/stock-transfers/document/abc')
      .set(auth());
    expect(invalid.status).toBe(400);
    expect(invalid.body.errors[0].msg).toBe('Invalid transfer ID format');
  });
});
