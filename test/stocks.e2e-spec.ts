import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { Inventory } from '../src/modules/inventory/inventories/inventory.entity.js';
import { Category } from '../src/modules/product/categories/category.entity.js';
import { Product } from '../src/modules/product/products/product.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Stocks (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  const save = <T extends object>(entity: new () => T, values: Partial<T>) => {
    const repository = testApp.dataSource.getRepository(entity);
    return repository.save(repository.create(values as T));
  };

  const inventory = (capacity = 100) =>
    save(Inventory, { name: 'Main', location: 'Mansoura', capacity });

  const capacityOf = async (id: string) =>
    (await testApp.dataSource.getRepository(Inventory).findOneByOrFail({ id }))
      .capacity;

  const product = async () => {
    const category = await save(Category, {
      category: `Cat ${randomBytes(5).toString('hex')}`,
    });
    return save(Product, {
      name: 'Rice',
      code: `R-${randomBytes(5).toString('hex')}`,
      wholesalePrice: 20,
      retailPrice: 25,
      tax: 0,
      categoryId: category.id,
    });
  };

  const addStock = async (
    inventoryId: string,
    body: Record<string, unknown>,
  ) => {
    const response = await http()
      .post(`/api/v1/stocks/${inventoryId}`)
      .set(auth())
      .send(body);
    expect(response.status).toBe(201);
    return response.body.data as { id: string };
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    token = (await createUser(testApp, { role: 'CEO' })).token;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('adds stock, takes it from the capacity and derives its status', async () => {
    const store = await inventory(100);
    const rice = await product();
    const response = await http()
      .post(`/api/v1/stocks/${store.id}`)
      .set(auth())
      .send({ productId: rice.id, quantity: '30', minQuantity: 5 });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      message: 'Stock added successfully',
      data: {
        id: expect.any(String),
        productId: rice.id,
        inventoryId: store.id,
        quantity: 30,
        minQuantity: 5,
        maxQuantity: 1000,
        status: 'in-stock',
        availableQuantity: 25,
        transactions: [],
        isActive: true,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
    expect(await capacityOf(store.id)).toBe(70);
  });

  it('refuses duplicates, overdrawn capacity and unknown references', async () => {
    const store = await inventory(10);
    const rice = await product();
    await addStock(store.id, { productId: rice.id, quantity: 4 });

    const duplicate = await http()
      .post(`/api/v1/stocks/${store.id}`)
      .set(auth())
      .send({ productId: rice.id, quantity: 1 });
    expect(duplicate.status).toBe(400);
    expect(duplicate.body.message).toBe(
      '🛑 Stock already exists for this product in inventory',
    );

    const tooMuch = await http()
      .post(`/api/v1/stocks/${store.id}`)
      .set(auth())
      .send({ productId: (await product()).id, quantity: 7 });
    expect(tooMuch.status).toBe(400);
    expect(tooMuch.body.message).toBe('🛑 Insufficient capacity. Available: 6');

    const missingInventory = newObjectId();
    const noInventory = await http()
      .post(`/api/v1/stocks/${missingInventory}`)
      .set(auth())
      .send({ productId: rice.id, quantity: 1 });
    expect(noInventory.status).toBe(404);
    expect(noInventory.body.message).toBe(
      `🛑 No inventory found with ID: ${missingInventory}`,
    );

    const invalid = await http()
      .post(`/api/v1/stocks/${store.id}`)
      .set(auth())
      .send({ quantity: -1 });
    expect(invalid.status).toBe(400);
    expect(
      (invalid.body.errors as { msg: string }[]).map((error) => error.msg),
    ).toEqual(
      expect.arrayContaining([
        'Product ID is required',
        'Quantity cannot be negative',
      ]),
    );

    const unknownProduct = await http()
      .post(`/api/v1/stocks/${store.id}`)
      .set(auth())
      .send({ productId: newObjectId(), quantity: 1 });
    expect(unknownProduct.status).toBe(400);
    expect(unknownProduct.body.errors[0].msg).toBe('Product not found');
  });

  it('lists an inventory stocks and reads one populated', async () => {
    const store = await inventory();
    const rice = await product();
    const stock = await addStock(store.id, { productId: rice.id, quantity: 0 });

    const list = await http()
      .get(`/api/v1/stocks/stocks/${store.id}`)
      .set(auth());
    expect(list.status).toBe(200);
    expect(list.body).toMatchObject({
      message: 'Inventory stocks fetched successfully',
      results: 1,
      data: [{ id: stock.id, status: 'out-of-stock', productId: rice.id }],
    });

    const read = await http()
      .get(`/api/v1/stocks/${newObjectId()}/stocks/${stock.id}`)
      .set(auth());
    expect(read.status).toBe(200);
    expect(read.body.data).toMatchObject({
      productId: {
        _id: rice.id,
        name: 'Rice',
        code: rice.code,
        wholesalePrice: 20,
      },
      inventoryId: { _id: store.id, name: 'Main', location: 'Mansoura' },
    });

    const noInventory = await http()
      .get(`/api/v1/stocks/stocks/${newObjectId()}`)
      .set(auth());
    expect(noInventory.status).toBe(404);
  });

  it('updates the quantity against the capacity and deletes it back', async () => {
    const store = await inventory(50);
    const stock = await addStock(store.id, {
      productId: (await product()).id,
      quantity: 20,
    });

    const tooMuch = await http()
      .patch(`/api/v1/stocks/${stock.id}`)
      .set(auth())
      .send({ quantity: 60 });
    expect(tooMuch.status).toBe(400);
    expect(tooMuch.body.message).toBe(
      '🛑 Insufficient capacity. Available: 30',
    );

    const updated = await http()
      .patch(`/api/v1/stocks/${stock.id}`)
      .set(auth())
      .send({ quantity: 5, status: 'overstock' });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      message: 'Stock updated successfully',
      data: { quantity: 5, status: 'low-stock' },
    });
    expect(await capacityOf(store.id)).toBe(45);

    const deleted = await http()
      .delete(`/api/v1/stocks/${stock.id}`)
      .set(auth());
    expect(deleted.status).toBe(204);
    expect(await capacityOf(store.id)).toBe(50);

    const again = await http().delete(`/api/v1/stocks/${stock.id}`).set(auth());
    expect(again.status).toBe(404);
    expect(again.body.message).toBe(`🛑 No stock found with ID: ${stock.id}`);
  });

  it('keeps the capacity right under concurrent additions', async () => {
    const store = await inventory(10);
    const products = await Promise.all([product(), product(), product()]);
    const responses = await Promise.all(
      products.map((item) =>
        http()
          .post(`/api/v1/stocks/${store.id}`)
          .set(auth())
          .send({ productId: item.id, quantity: 4 }),
      ),
    );
    expect(responses.filter((r) => r.status === 201)).toHaveLength(2);
    expect(responses.filter((r) => r.status === 400)).toHaveLength(1);
    expect(await capacityOf(store.id)).toBe(2);
  });
});
