import request from 'supertest';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { UserOrganization } from '../src/modules/organization/organizations/user-organization.entity.js';
import {
  capacityOf,
  createInventoryRow,
  createProductRow,
  saveRow,
} from './utils/catalog.js';
import { createOrganizationRow } from './utils/organization.js';
import {
  createCustomerRow,
  createSaleOrder,
  stockOf,
  stockUp,
} from './utils/sales.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const nextWeek = () => new Date(Date.now() + 7 * 864e5).toISOString();

describe('Sale orders (e2e)', () => {
  let testApp: TestApp;
  let admin: { user: User; token: string };
  let member: { user: User; token: string };
  let outsider: { user: User; token: string };
  let organizationId: string;
  let customerId: string;
  const http = () => request(testApp.app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const references = () => ({ customerId, organizationId });

  const status = (action: string, id: string, token = member.token) =>
    http()
      .patch(`/api/v1/sale-orders/${action}/${id}`)
      .set(as(token))
      .send({ status: 'approved' });

  const post = (body: object, token = member.token) =>
    http()
      .post('/api/v1/sale-orders')
      .set(as(token))
      .send({
        ...references(),
        expectedDeliveryDate: nextWeek(),
        currency: 'EGP',
        ...body,
      });

  beforeAll(async () => {
    testApp = await createTestApp();
    admin = await createUser(testApp, { role: 'admin' });
    member = await createUser(testApp, { role: 'employee' });
    outsider = await createUser(testApp, { role: 'employee' });
    organizationId = (await createOrganizationRow(testApp, admin.user.id)).id;
    await saveRow(testApp, UserOrganization, {
      userId: member.user.id,
      organizationId,
    });
    customerId = (await createCustomerRow(testApp)).id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates an order priced from the product, with tax, discount and shipping', async () => {
    const store = await createInventoryRow(testApp);
    const rice = await createProductRow(testApp, { wholesalePrice: 20 });
    await stockUp(testApp, rice.id, store.id, 50);

    const response = await post({
      products: [
        {
          productId: rice.id,
          inventoryId: store.id,
          quantity: '10',
          wholesalePrice: 99,
          retailPrice: 25,
          discount: 10,
          tax: 14,
        },
      ],
      shippingCost: 5,
      status: 'delivered',
      invoiceNumber: 'SO-FORGED',
    });

    expect(response.status).toBe(201);
    expect(response.body.message).toBe('Sale order created successfully');
    const order = response.body.data;
    expect(order.invoiceNumber).toMatch(/^SO-\d{6}-\d{4}$/);
    expect(order.status).toBe('draft');
    expect(order.products).toEqual([
      {
        product: { id: rice.id, name: rice.name, code: rice.code },
        quantity: 10,
        wholesalePrice: 20,
        retailPrice: 25,
        discount: 10,
        tax: 14,
        total: 205.2,
        inventory: store.id,
      },
    ]);
    expect(order.totalAmount).toBeCloseTo(210.2);
    expect(order.paymentStatus).toBe('pending');
    expect(order.customer).toEqual({ id: customerId });
  });

  it('reports the legacy field errors and missing references', async () => {
    const missing = await http()
      .post('/api/v1/sale-orders')
      .set(as(member.token))
      .send({});
    expect(missing.status).toBe(400);
    const messages = (missing.body.errors as { msg: string }[]).map(
      (error) => error.msg,
    );
    expect(messages).toEqual(
      expect.arrayContaining([
        'select customer you want to sell to',
        'select organization',
        'Products array is required',
        'Expected delivery date is required',
        'Currency is required',
      ]),
    );

    const rice = await createProductRow(testApp);
    const unknown = await post({
      customerId: '507f1f77bcf86cd799439011',
      products: [
        {
          productId: rice.id,
          quantity: 1,
          wholesalePrice: 1,
          retailPrice: 1,
          tax: -1,
        },
      ],
    });
    expect(unknown.status).toBe(400);
    expect(unknown.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'products[0].tax',
          msg: 'Tax must be a positive number',
        }),
      ]),
    );
    const notFound = await post({
      customerId: '507f1f77bcf86cd799439011',
      products: [
        { productId: rice.id, quantity: 1, wholesalePrice: 1, retailPrice: 1 },
      ],
    });
    expect(notFound.body.errors).toEqual([
      expect.objectContaining({
        path: 'customerId',
        msg: 'Customer not found',
      }),
    ]);
  });

  it('checks stock at creation and sells a line without inventory from the fullest one', async () => {
    const small = await createInventoryRow(testApp);
    const large = await createInventoryRow(testApp);
    const rice = await createProductRow(testApp);
    await stockUp(testApp, rice.id, small.id, 5);
    await stockUp(testApp, rice.id, large.id, 30);
    const line = { productId: rice.id, wholesalePrice: 20, retailPrice: 25 };

    const short = await post({
      products: [{ ...line, inventoryId: small.id, quantity: 6 }],
    });
    expect(short.status).toBe(400);
    expect(short.body.message).toBe(
      `Insufficient stock for product ${rice.id}. Available: 5, Requested: 6`,
    );

    const elsewhere = await createInventoryRow(testApp);
    const none = await post({
      products: [{ ...line, inventoryId: elsewhere.id, quantity: 1 }],
    });
    expect(none.status).toBe(404);
    expect(none.body.message).toBe(
      `Stock not found for product ${rice.id} in inventory ${elsewhere.id}`,
    );

    const located = await post({ products: [{ ...line, quantity: 20 }] });
    expect(located.status).toBe(201);
    expect(located.body.data.products[0].inventory).toBe(large.id);
  });

  it('refuses orders for, and reads of, organizations the user is not in', async () => {
    const { order } = await createSaleOrder(
      testApp,
      member.token,
      references(),
    );
    const rice = await createProductRow(testApp);
    const create = await post(
      {
        products: [
          {
            productId: rice.id,
            quantity: 1,
            wholesalePrice: 1,
            retailPrice: 1,
          },
        ],
      },
      outsider.token,
    );
    expect(create.status).toBe(403);

    const read = await http()
      .get(`/api/v1/sale-orders/${order.id}`)
      .set(as(outsider.token));
    expect(read.status).toBe(403);
    expect(read.body.message).toBe('Unauthorized to access this sale order');

    const list = await http()
      .get('/api/v1/sale-orders/status/draft')
      .set(as(outsider.token));
    expect(list.status).toBe(200);
    expect(list.body.data).toEqual([]);
  });

  it('takes stock out when shipped and puts it back when a shipped order is canceled', async () => {
    const { order, productId, inventoryId } = await createSaleOrder(
      testApp,
      member.token,
      references(),
      { quantity: 10, stock: 50 },
    );
    expect((await status('approve', order.id)).status).toBe(200);

    const shipped = await status('ship', order.id);
    expect(shipped.status).toBe(200);
    expect(shipped.body.data.status).toBe('shipped');
    expect(await stockOf(testApp, productId, inventoryId)).toBe(40);
    expect(await capacityOf(testApp, inventoryId)).toBe(110);

    const canceled = await status('cancel', order.id);
    expect(canceled.status).toBe(200);
    expect(canceled.body.data.status).toBe('canceled');
    expect(await stockOf(testApp, productId, inventoryId)).toBe(50);
    expect(await capacityOf(testApp, inventoryId)).toBe(100);

    const again = await status('cancel', order.id);
    expect(again.status).toBe(400);
    expect(again.body.message).toBe(
      'Cannot transition from canceled to canceled',
    );
    expect(await stockOf(testApp, productId, inventoryId)).toBe(50);
  });

  it('cancels an order that never shipped without adding stock', async () => {
    const { order, productId, inventoryId } = await createSaleOrder(
      testApp,
      member.token,
      references(),
    );
    await status('approve', order.id);
    expect((await status('cancel', order.id)).status).toBe(200);
    expect(await stockOf(testApp, productId, inventoryId)).toBe(50);
  });

  it('refuses to ship more than the stock holds and keeps the order approved', async () => {
    const { order, productId, inventoryId } = await createSaleOrder(
      testApp,
      member.token,
      references(),
      { quantity: 10, stock: 10 },
    );
    await status('approve', order.id);
    await testApp.dataSource
      .getRepository('Stock')
      .update({ productId, inventoryId }, { quantity: 4 });

    const shipped = await status('ship', order.id);
    expect(shipped.status).toBe(400);
    expect(shipped.body.message).toBe(
      `Insufficient stock for product ${productId}. Available: 4, Requested: 10`,
    );
    const read = await http()
      .get(`/api/v1/sale-orders/${order.id}`)
      .set(as(member.token));
    expect(read.body.data.status).toBe('approved');
  });

  it('delivers a shipped order without moving stock again', async () => {
    const { order, productId, inventoryId } = await createSaleOrder(
      testApp,
      member.token,
      references(),
    );
    await status('approve', order.id);
    await status('ship', order.id);
    const delivered = await status('deliver', order.id);
    expect(delivered.status).toBe(200);
    expect(delivered.body.message).toBe(
      'Sale order marked as delivered successfully',
    );
    expect(await stockOf(testApp, productId, inventoryId)).toBe(40);
  });

  it('updates drafts only, recomputing the total and following the transitions', async () => {
    const { order } = await createSaleOrder(
      testApp,
      member.token,
      references(),
    );
    const update = (body: object) =>
      http()
        .patch(`/api/v1/sale-orders/${order.id}`)
        .set(as(member.token))
        .send(body);

    const shipping = await update({ shippingCost: 7, invoiceNumber: 'X' });
    expect(shipping.status).toBe(200);
    expect(shipping.body.data.totalAmount).toBe(207);
    expect(shipping.body.data.invoiceNumber).toBe(order.invoiceNumber);

    const jump = await update({ status: 'shipped' });
    expect(jump.status).toBe(400);
    expect(jump.body.message).toBe('Cannot transition from draft to shipped');

    await status('approve', order.id);
    const late = await update({ notes: 'too late' });
    expect(late.status).toBe(400);
    expect(late.body.message).toBe('Cannot update order with status: approved');
  });

  it('soft deletes drafts only (admin)', async () => {
    const draft = (await createSaleOrder(testApp, member.token, references()))
      .order;
    const approved = (
      await createSaleOrder(testApp, member.token, references())
    ).order;
    await status('approve', approved.id);

    const employee = await http()
      .delete(`/api/v1/sale-orders/${draft.id}`)
      .set(as(member.token));
    expect(employee.status).toBe(403);

    const removed = await http()
      .delete(`/api/v1/sale-orders/${draft.id}`)
      .set(as(admin.token));
    expect(removed.status).toBe(204);
    const gone = await http()
      .get(`/api/v1/sale-orders/${draft.id}`)
      .set(as(admin.token));
    expect(gone.status).toBe(404);

    const refused = await http()
      .delete(`/api/v1/sale-orders/${approved.id}`)
      .set(as(admin.token));
    expect(refused.status).toBe(400);
    expect(refused.body.message).toBe(
      'Cannot delete order with status: approved',
    );
  });

  it('reads one order with its references populated', async () => {
    const { order, inventoryId } = await createSaleOrder(
      testApp,
      member.token,
      references(),
    );
    const response = await http()
      .get(`/api/v1/sale-orders/${order.id}`)
      .set(as(member.token));
    expect(response.status).toBe(200);
    expect(response.body.data.customer.name).toMatch(/^Customer /);
    expect(response.body.data.products[0].inventory).toEqual(
      expect.objectContaining({ _id: inventoryId, location: 'Mansoura' }),
    );
    expect(response.body.data.createdBy.email).toBe(member.user.email);

    const invalid = await http()
      .get('/api/v1/sale-orders/not-an-id')
      .set(as(member.token));
    expect(invalid.status).toBe(400);
  });
});
