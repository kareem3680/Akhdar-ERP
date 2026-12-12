import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { JournalEntry } from '../src/modules/accounting/journal-entries/journal-entry.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { Stock } from '../src/modules/inventory/stocks/stock.entity.js';
import { capacityOf, saveRow, tag } from './utils/catalog.js';
import { createOrganizationRow } from './utils/organization.js';
import { createCustomerRow, createSaleOrder, stockOf } from './utils/sales.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Stock out against sale orders (e2e)', () => {
  let testApp: TestApp;
  let admin: { user: User; token: string };
  let references: { customerId: string; organizationId: string };
  const http = () => request(testApp.app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  const stockOut = (id: string, token = admin.token) =>
    http().post(`/api/v1/stocks/sale-orders/stock-out/${id}`).set(as(token));
  const status = (action: string, id: string) =>
    http()
      .patch(`/api/v1/sale-orders/${action}/${id}`)
      .set(as(admin.token))
      .send({ status: 'approved' });

  beforeAll(async () => {
    testApp = await createTestApp();
    admin = await createUser(testApp, { role: 'admin' });
    references = {
      customerId: (await createCustomerRow(testApp)).id,
      organizationId: (await createOrganizationRow(testApp, admin.user.id)).id,
    };
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('takes the goods out, delivers the order and posts the sale', async () => {
    await saveRow(testApp, Journal, {
      name: 'Sales',
      journalType: 'sales',
      code: `J-${tag()}`,
    });
    await saveRow(testApp, Account, {
      name: 'sales-revenue',
      code: `A-${tag()}`,
      type: 'revenue',
    });
    await saveRow(testApp, Account, {
      name: 'cash/bank',
      code: `A-${tag()}`,
      type: 'asset',
    });
    const { order, productId, inventoryId } = await createSaleOrder(
      testApp,
      admin.token,
      references,
      { quantity: 10, stock: 50 },
    );
    const entries = testApp.dataSource.getRepository(JournalEntry);
    const before = await entries.count();

    const response = await stockOut(order.id);
    expect(response.status).toBe(200);
    expect(response.body.message).toBe('Stock out completed successfully');
    expect(response.body.data).toEqual(
      expect.objectContaining({ id: order.id, status: 'delivered' }),
    );
    expect(await stockOf(testApp, productId, inventoryId)).toBe(40);
    expect(await capacityOf(testApp, inventoryId)).toBe(110);

    const posted = await entries.find({
      relations: { lines: true },
      order: { createdAt: 'DESC' },
    });
    expect(posted).toHaveLength(before + 1);
    expect(
      (posted[0]?.lines ?? []).map(({ debit, credit }) => ({ debit, credit })),
    ).toEqual(
      expect.arrayContaining([
        { debit: 0, credit: 200 },
        { debit: 200, credit: 0 },
      ]),
    );

    const again = await stockOut(order.id);
    expect(again.status).toBe(400);
    expect(again.body.message).toBe('🛑 Sale order has already been delivered');
    expect(await stockOf(testApp, productId, inventoryId)).toBe(40);
  });

  it('does not take out again what shipping already took', async () => {
    const { order, productId, inventoryId } = await createSaleOrder(
      testApp,
      admin.token,
      references,
    );
    await status('approve', order.id);
    await status('ship', order.id);
    expect(await stockOf(testApp, productId, inventoryId)).toBe(40);

    const response = await stockOut(order.id);
    expect(response.status).toBe(200);
    expect(await stockOf(testApp, productId, inventoryId)).toBe(40);
  });

  it('refuses canceled orders, short stock, unknown orders and other roles', async () => {
    const canceled = await createSaleOrder(testApp, admin.token, references);
    await status('cancel', canceled.order.id);
    const refused = await stockOut(canceled.order.id);
    expect(refused.status).toBe(400);
    expect(refused.body.message).toBe(
      '🛑 Cannot stock out a sale order with status: canceled',
    );

    const short = await createSaleOrder(testApp, admin.token, references, {
      quantity: 10,
      stock: 10,
    });
    await testApp.dataSource
      .getRepository(Stock)
      .update(
        { productId: short.productId, inventoryId: short.inventoryId },
        { quantity: 3 },
      );
    const insufficient = await stockOut(short.order.id);
    expect(insufficient.status).toBe(400);
    expect(insufficient.body.message).toBe(
      `🛑 Insufficient stock for product: ${short.productId}`,
    );
    expect(await stockOf(testApp, short.productId, short.inventoryId)).toBe(3);

    const missing = await stockOut('507f1f77bcf86cd799439011');
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe(
      '🛑 No sale order found with ID: 507f1f77bcf86cd799439011',
    );

    const employee = await createUser(testApp, { role: 'employee' });
    expect((await stockOut(short.order.id, employee.token)).status).toBe(403);
  });

  it("refuses a CEO outside the order's organization and leaves the stock", async () => {
    const { order, productId, inventoryId } = await createSaleOrder(
      testApp,
      admin.token,
      references,
    );
    const ceo = await createUser(testApp, { role: 'CEO' });

    const refused = await stockOut(order.id, ceo.token);

    expect(refused.status).toBe(403);
    expect(refused.body.message).toBe(
      'Unauthorized to deliver this sale order',
    );
    expect(await stockOf(testApp, productId, inventoryId)).toBe(50);
  });
});
