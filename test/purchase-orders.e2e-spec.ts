import { randomBytes, randomInt } from 'node:crypto';
import request from 'supertest';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { Inventory } from '../src/modules/inventory/inventories/inventory.entity.js';
import { Stock } from '../src/modules/inventory/stocks/stock.entity.js';
import { Supplier } from '../src/modules/inventory/suppliers/supplier.entity.js';
import { UserOrganization } from '../src/modules/organization/organizations/user-organization.entity.js';
import { Category } from '../src/modules/product/categories/category.entity.js';
import { Product } from '../src/modules/product/products/product.entity.js';
import { PurchaseOrder } from '../src/modules/purchase/purchase-orders/purchase-order.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createOrganizationRow } from './utils/organization.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const tag = () => randomBytes(5).toString('hex');
const nextWeek = () => new Date(Date.now() + 7 * 864e5).toISOString();

describe('Purchase orders (e2e)', () => {
  let testApp: TestApp;
  let admin: { user: User; token: string };
  let member: { user: User; token: string };
  let outsider: { user: User; token: string };
  let organizationId: string;
  let supplierId: string;
  const http = () => request(testApp.app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  const save = <T extends object>(entity: new () => T, values: Partial<T>) => {
    const repository = testApp.dataSource.getRepository(entity);
    return repository.save(repository.create(values as T));
  };

  const inventory = (capacity = 100) =>
    save(Inventory, { name: `Store ${tag()}`, location: 'Mansoura', capacity });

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

  const line = (productId: string, inventoryId: string, quantity = 10) => ({
    productId,
    inventoryId,
    quantity,
    wholesalePrice: 20,
    retailPrice: 25,
    discount: 10,
  });

  const createOrder = async (
    products: ReturnType<typeof line>[],
    token = member.token,
  ) => {
    const response = await http()
      .post('/api/v1/purchase-orders')
      .set(as(token))
      .send({
        supplierId,
        organizationId,
        products,
        expectedDeliveryDate: nextWeek(),
        currency: 'EGP',
      });
    expect(response.status).toBe(201);
    return response.body.data as { id: string; invoiceNumber: string };
  };

  const status = (action: string, id: string, token = member.token) =>
    http()
      .patch(`/api/v1/purchase-orders/${action}/${id}`)
      .set(as(token))
      .send({ status: 'approved' });

  const capacityOf = async (id: string) =>
    (await testApp.dataSource.getRepository(Inventory).findOneByOrFail({ id }))
      .capacity;

  beforeAll(async () => {
    testApp = await createTestApp();
    admin = await createUser(testApp, { role: 'admin' });
    member = await createUser(testApp, { role: 'employee' });
    outsider = await createUser(testApp, { role: 'employee' });
    organizationId = (await createOrganizationRow(testApp, admin.user.id)).id;
    await save(UserOrganization, {
      userId: member.user.id,
      organizationId,
    });
    supplierId = (
      await save(Supplier, {
        name: 'Nile Foods',
        address: 'Cairo Street 1',
        createdById: admin.user.id,
        phone: `+2010${randomInt(10_000_000, 99_999_999)}`,
      })
    ).id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates an order with computed lines, total and invoice number', async () => {
    const store = await inventory();
    const rice = await product();
    const response = await http()
      .post('/api/v1/purchase-orders')
      .set(as(member.token))
      .send({
        supplierId,
        organizationId,
        products: [{ ...line(rice.id, store.id), quantity: '10' }],
        expectedDeliveryDate: nextWeek(),
        currency: 'EGP',
        notes: '  urgent  ',
      });

    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      message: 'Purchase order created successfully',
      data: {
        id: expect.any(String),
        invoiceNumber: expect.stringMatching(
          new RegExp(`^PO-${now.getFullYear()}${month}-\\d{4}$`),
        ),
        supplier: { id: supplierId },
        organization: { id: organizationId },
        products: [
          {
            product: { id: rice.id, name: rice.name },
            quantity: 10,
            deliveredQuantity: 0,
            remainingQuantity: 10,
            retailPrice: 25,
            wholesalePrice: 20,
            discount: 10,
            total: 180,
            inventory: store.id,
          },
        ],
        expectedDeliveryDate: expect.any(String),
        currency: 'EGP',
        status: 'draft',
        notes: 'urgent',
        createdBy: { id: member.user.id },
        totalAmount: 180,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });

    const second = await createOrder([line(rice.id, store.id)]);
    const number = (value: string) => Number(value.split('-')[2]);
    expect(number(second.invoiceNumber)).toBe(
      number(response.body.data.invoiceNumber as string) + 1,
    );
  });

  it('answers the legacy field errors and existence checks', async () => {
    const invalid = await http()
      .post('/api/v1/purchase-orders')
      .set(as(member.token))
      .send({
        supplierId: 'x',
        products: [{ productId: 'y', quantity: 0, wholesalePrice: -1 }],
        expectedDeliveryDate: '2000-01-01',
        currency: 'GBP',
      });
    expect(invalid.status).toBe(400);
    expect(
      (invalid.body.errors as { path: string; msg: string }[]).map(
        ({ path, msg }) => [path, msg],
      ),
    ).toEqual(
      expect.arrayContaining([
        ['supplierId', 'Invalid Supplier ID format'],
        ['organizationId', 'Purchase order must belong to an organization'],
        ['products[0].productId', 'Invalid Product ID format'],
        ['products[0].quantity', 'Quantity must be at least 1'],
        [
          'products[0].wholesalePrice',
          'wholesalePrice must be a positive number',
        ],
        ['products[0].retailPrice', 'enter retailPrice of the product'],
        ['products[0].inventoryId', 'Inventory ID is required'],
        [
          'expectedDeliveryDate',
          'Expected delivery date must be in the future',
        ],
        ['currency', 'Invalid currency'],
      ]),
    );

    const missing = await http()
      .post('/api/v1/purchase-orders')
      .set(as(admin.token))
      .send({
        supplierId: newObjectId(),
        organizationId: newObjectId(),
        products: [line(newObjectId(), newObjectId())],
        expectedDeliveryDate: nextWeek(),
        currency: 'EGP',
      });
    expect(missing.status).toBe(400);
    expect(
      (missing.body.errors as { path: string; msg: string }[]).map(
        ({ path, msg }) => [path, msg],
      ),
    ).toEqual([
      ['supplierId', 'Supplier not found'],
      ['organizationId', 'Organization not found'],
      ['products[0].productId', 'Product not found'],
      ['products[0].inventoryId', 'Inventory not found'],
    ]);
  });

  it('refuses a line larger than its inventory capacity', async () => {
    const small = await inventory(5);
    const rice = await product();
    const response = await http()
      .post('/api/v1/purchase-orders')
      .set(as(member.token))
      .send({
        supplierId,
        organizationId,
        products: [line(rice.id, small.id, 6)],
        expectedDeliveryDate: nextWeek(),
        currency: 'EGP',
      });
    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      `Inventory ${small.name} cannot accept this quantity. Available capacity: 5, Requested: 6`,
    );
  });

  it('keeps orders inside the organizations of non-admin users', async () => {
    const store = await inventory();
    const rice = await product();
    const order = await createOrder([line(rice.id, store.id)]);

    const foreign = await http()
      .post('/api/v1/purchase-orders')
      .set(as(outsider.token))
      .send({
        supplierId,
        organizationId,
        products: [line(rice.id, store.id)],
        expectedDeliveryDate: nextWeek(),
        currency: 'EGP',
      });
    expect(foreign.status).toBe(403);

    const read = await http()
      .get(`/api/v1/purchase-orders/${order.id}`)
      .set(as(outsider.token));
    expect(read.status).toBe(403);
    expect(read.body.message).toBe(
      'Unauthorized to access this purchase order',
    );

    const update = await http()
      .patch(`/api/v1/purchase-orders/${order.id}`)
      .set(as(outsider.token))
      .send({ notes: 'mine' });
    expect(update.body.message).toBe(
      'Unauthorized to update this purchase order',
    );
    expect((await status('approve', order.id, outsider.token)).status).toBe(
      403,
    );

    const outsiderList = await http()
      .get('/api/v1/purchase-orders')
      .set(as(outsider.token));
    expect(outsiderList.body.results).toBe(0);
    const memberList = await http()
      .get('/api/v1/purchase-orders')
      .query({ limit: 1000 })
      .set(as(member.token));
    expect(memberList.body.data.map(({ id }: { id: string }) => id)).toContain(
      order.id,
    );
  });

  it('reads an order populated and lists them', async () => {
    const store = await inventory();
    const rice = await product();
    const order = await createOrder([line(rice.id, store.id)]);

    const read = await http()
      .get(`/api/v1/purchase-orders/${order.id}`)
      .set(as(member.token));
    expect(read.status).toBe(200);
    expect(read.body.message).toBe('Purchase order retrieved successfully');
    expect(read.body.data).toMatchObject({
      supplier: { id: supplierId, name: 'Nile Foods' },
      organization: { id: organizationId, tradeName: expect.any(String) },
      createdBy: {
        id: member.user.id,
        name: member.user.name,
        email: member.user.email,
      },
      products: [
        {
          product: { id: rice.id, name: rice.name },
          inventory: {
            _id: store.id,
            name: store.name,
            location: 'Mansoura',
            capacity: 100,
          },
        },
      ],
    });

    const drafts = await http()
      .get('/api/v1/purchase-orders/status/draft')
      .query({ limit: 1000 })
      .set(as(admin.token));
    expect(drafts.body.message).toBe(
      'Draft purchase orders fetched successfully',
    );
    expect(drafts.body.data.map(({ id }: { id: string }) => id)).toContain(
      order.id,
    );
    const approved = await http()
      .get('/api/v1/purchase-orders/status/approved')
      .query({ limit: 1000 })
      .set(as(admin.token));
    expect(
      approved.body.data.map(({ id }: { id: string }) => id),
    ).not.toContain(order.id);

    const invalid = await http()
      .get('/api/v1/purchase-orders/abc')
      .set(as(admin.token));
    expect(invalid.status).toBe(400);
    expect(invalid.body.errors[0].msg).toBe('Invalid Purchase Order ID Format');
  });

  it('updates drafts only, replacing lines and following the transitions', async () => {
    const store = await inventory();
    const rice = await product();
    const sugar = await product();
    const order = await createOrder([line(rice.id, store.id)]);

    const updated = await http()
      .patch(`/api/v1/purchase-orders/${order.id}`)
      .set(as(member.token))
      .send({
        products: [line(sugar.id, store.id, 4)],
        notes: 'changed',
        totalAmount: 1,
        organizationId: newObjectId(),
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      organization: { id: organizationId },
      notes: 'changed',
      totalAmount: 72,
      products: [{ product: { id: sugar.id }, quantity: 4, total: 72 }],
    });

    const skip = await http()
      .patch(`/api/v1/purchase-orders/${order.id}`)
      .set(as(member.token))
      .send({ status: 'delivered' });
    expect(skip.status).toBe(400);
    expect(skip.body.message).toBe('Cannot transition from draft to delivered');

    const approve = await http()
      .patch(`/api/v1/purchase-orders/${order.id}`)
      .set(as(member.token))
      .send({ status: 'approved' });
    expect(approve.body.data.status).toBe('approved');

    const locked = await http()
      .patch(`/api/v1/purchase-orders/${order.id}`)
      .set(as(member.token))
      .send({ notes: 'late' });
    expect(locked.status).toBe(400);
    expect(locked.body.message).toBe(
      'Cannot update order with status: approved',
    );
  });

  it('moves through the statuses and refuses skipped steps', async () => {
    const store = await inventory();
    const rice = await product();
    const order = await createOrder([line(rice.id, store.id)]);

    const noStatus = await http()
      .patch(`/api/v1/purchase-orders/ship/${order.id}`)
      .set(as(member.token))
      .send({});
    expect(noStatus.status).toBe(400);
    expect(
      (noStatus.body.errors as { msg: string }[]).map(({ msg }) => msg),
    ).toContain('Status is required');

    const early = await status('ship', order.id);
    expect(early.status).toBe(400);
    expect(early.body.message).toBe('Cannot transition from draft to shipped');

    const approved = await status('approve', order.id);
    expect(approved.status).toBe(200);
    expect(approved.body).toMatchObject({
      message: 'Purchase order approved successfully',
      data: { status: 'approved' },
    });
    expect((await status('ship', order.id)).body.data.status).toBe('shipped');
    const canceled = await status('cancel', order.id);
    expect(canceled.body).toMatchObject({
      message: 'Purchase order canceled successfully',
      data: { status: 'canceled' },
    });
    expect((await status('approve', order.id)).body.message).toBe(
      'Cannot transition from canceled to approved',
    );
  });

  it('delivers in parts into stock and capacity, and closes the order when complete', async () => {
    const store = await inventory(100);
    const rice = await product();
    const sugar = await product();
    const order = await createOrder([
      line(rice.id, store.id, 10),
      line(sugar.id, store.id, 5),
    ]);

    const draft = await http()
      .patch(`/api/v1/purchase-orders/deliver/${order.id}`)
      .set(as(member.token))
      .send({ deliveredQuantities: [1, 1] });
    expect(draft.body.message).toBe('Cannot deliver order with status: draft');
    await status('approve', order.id);

    const missing = await http()
      .patch(`/api/v1/purchase-orders/deliver/${order.id}`)
      .set(as(member.token))
      .send({});
    expect(missing.status).toBe(400);

    const tooMany = await http()
      .patch(`/api/v1/purchase-orders/deliver/${order.id}`)
      .set(as(member.token))
      .send({ deliveredQuantities: [4, 6] });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.message).toBe(
      `Delivered quantity for product ${sugar.name} exceeds remaining quantity. Remaining: 5, Delivered: 6`,
    );
    expect(await capacityOf(store.id)).toBe(100);

    const first = await http()
      .patch(`/api/v1/purchase-orders/deliver/${order.id}`)
      .set(as(member.token))
      .send({ deliveredQuantities: [4] });
    expect(first.status).toBe(200);
    expect(first.body.message).toBe(
      'Purchase order delivery recorded successfully',
    );
    expect(first.body.data.status).toBe('approved');
    expect(first.body.data.products).toMatchObject([
      { deliveredQuantity: 4, remainingQuantity: 6 },
      { deliveredQuantity: 0, remainingQuantity: 5 },
    ]);
    expect(await capacityOf(store.id)).toBe(96);

    const second = await http()
      .patch(`/api/v1/purchase-orders/deliver/${order.id}`)
      .set(as(member.token))
      .send({ deliveredQuantities: [6, 5] });
    expect(second.body.data.status).toBe('delivered');
    expect(await capacityOf(store.id)).toBe(85);

    const stock = await testApp.dataSource.getRepository(Stock).findOne({
      where: { productId: rice.id, inventoryId: store.id },
      relations: { transactions: true },
    });
    expect(stock?.quantity).toBe(10);
    expect(stock?.transactions).toHaveLength(2);
    expect(stock?.transactions?.[0]).toMatchObject({
      type: 'purchase',
      referenceId: order.id,
      referenceType: 'PurchaseOrder',
      performedById: member.user.id,
    });

    const again = await http()
      .patch(`/api/v1/purchase-orders/deliver/${order.id}`)
      .set(as(member.token))
      .send({ deliveredQuantities: [1] });
    expect(again.body.message).toBe(
      'Cannot deliver order with status: delivered',
    );
  });

  it('refuses a delivery the inventory has no room for', async () => {
    const store = await inventory(10);
    const rice = await product();
    const order = await createOrder([line(rice.id, store.id, 8)]);
    await status('approve', order.id);
    await testApp.dataSource
      .getRepository(Inventory)
      .update({ id: store.id }, { capacity: 3 });

    const response = await http()
      .patch(`/api/v1/purchase-orders/deliver/${order.id}`)
      .set(as(member.token))
      .send({ deliveredQuantities: [8] });
    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      `Inventory ${store.name} cannot accept this quantity. Available capacity: 3, Requested: 8`,
    );
  });

  it('soft-deletes drafts only, for admins', async () => {
    const store = await inventory();
    const rice = await product();
    const order = await createOrder([line(rice.id, store.id)]);

    expect(
      (
        await http()
          .delete(`/api/v1/purchase-orders/${order.id}`)
          .set(as(member.token))
      ).status,
    ).toBe(403);
    const deleted = await http()
      .delete(`/api/v1/purchase-orders/${order.id}`)
      .set(as(admin.token));
    expect(deleted.status).toBe(204);
    expect(
      (
        await testApp.dataSource
          .getRepository(PurchaseOrder)
          .findOneByOrFail({ id: order.id })
      ).isActive,
    ).toBe(false);
    expect(
      (
        await http()
          .get(`/api/v1/purchase-orders/${order.id}`)
          .set(as(admin.token))
      ).status,
    ).toBe(404);

    const approved = await createOrder([line(rice.id, store.id)]);
    await status('approve', approved.id);
    const refused = await http()
      .delete(`/api/v1/purchase-orders/${approved.id}`)
      .set(as(admin.token));
    expect(refused.status).toBe(400);
    expect(refused.body.message).toBe(
      'Cannot delete order with status: approved',
    );
  });
});
