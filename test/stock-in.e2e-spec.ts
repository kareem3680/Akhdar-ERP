import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { JournalEntry } from '../src/modules/accounting/journal-entries/journal-entry.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { Stock } from '../src/modules/inventory/stocks/stock.entity.js';
import { UserOrganization } from '../src/modules/organization/organizations/user-organization.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import {
  capacityOf,
  createInventoryRow,
  createProductRow,
  createSupplierRow,
  saveRow,
  tag,
} from './utils/catalog.js';
import { createOrganizationRow } from './utils/organization.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Stock in (e2e)', () => {
  let testApp: TestApp;
  let admin: { user: User; token: string };
  let organizationId: string;
  let supplierId: string;
  const http = () => request(testApp.app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  /** An approved order of `quantity` units at 20 each, 10 % off (18 a unit). */
  const approvedOrder = async (
    lines: { productId: string; inventoryId: string; quantity: number }[],
  ) => {
    const created = await http()
      .post('/api/v1/purchase-orders')
      .set(as(admin.token))
      .send({
        supplierId,
        organizationId,
        products: lines.map((line) => ({
          ...line,
          wholesalePrice: 20,
          retailPrice: 25,
          discount: 10,
        })),
        expectedDeliveryDate: new Date(Date.now() + 864e5).toISOString(),
        currency: 'EGP',
      });
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    await http()
      .patch(`/api/v1/purchase-orders/approve/${id}`)
      .set(as(admin.token))
      .send({ status: 'approved' });
    return id;
  };

  const stockIn = (id: string, products: unknown, token = admin.token) =>
    http()
      .post(`/api/v1/stocks/purchase-orders/stock-in/${id}`)
      .set(as(token))
      .send({ products });

  beforeAll(async () => {
    testApp = await createTestApp();
    admin = await createUser(testApp, { role: 'admin' });
    organizationId = (await createOrganizationRow(testApp, admin.user.id)).id;
    supplierId = (await createSupplierRow(testApp, admin.user.id)).id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('receives goods into the named inventory, closes the order and posts the purchase', async () => {
    await saveRow(testApp, Journal, {
      name: 'Purchases',
      journalType: 'purchases',
      code: `J-${tag()}`,
    });
    await saveRow(testApp, Account, {
      name: 'purchases-expense',
      code: `A-${tag()}`,
      type: 'expense',
    });
    await saveRow(testApp, Account, {
      name: 'supplier (AP)',
      code: `A-${tag()}`,
      type: 'liability',
    });
    const planned = await createInventoryRow(testApp);
    const actual = await createInventoryRow(testApp, 50);
    const rice = await createProductRow(testApp);
    const id = await approvedOrder([
      { productId: rice.id, inventoryId: planned.id, quantity: 10 },
    ]);
    const entries = testApp.dataSource.getRepository(JournalEntry);
    const before = await entries.count();

    const partial = await stockIn(id, [
      { inventoryId: actual.id, productId: rice.id, deliveredQuantity: '4' },
    ]);
    expect(partial.status).toBe(200);
    expect(partial.body).toEqual({
      message: 'Stock in completed successfully',
      data: {
        purchaseOrder: expect.objectContaining({
          id,
          status: 'approved',
          products: [
            expect.objectContaining({
              deliveredQuantity: 4,
              remainingQuantity: 6,
            }),
          ],
        }),
        stocks: [
          expect.objectContaining({
            productId: rice.id,
            inventoryId: actual.id,
            quantity: 4,
            status: 'low-stock',
          }),
        ],
      },
    });
    expect(await capacityOf(testApp, actual.id)).toBe(46);

    const rest = await stockIn(id, [
      { inventoryId: actual.id, productId: rice.id, deliveredQuantity: 6 },
    ]);
    expect(rest.body.data.purchaseOrder.status).toBe('delivered');
    expect(rest.body.data.stocks[0].quantity).toBe(10);
    expect(await capacityOf(testApp, planned.id)).toBe(100);

    const posted = await entries.find({
      relations: { lines: true },
      order: { createdAt: 'ASC' },
    });
    expect(posted).toHaveLength(before + 2);
    expect(
      posted
        .slice(-2)
        .map((entry) =>
          [...(entry.lines ?? [])]
            .sort((a, b) => a.position - b.position)
            .map(({ debit, credit }) => [debit, credit]),
        ),
    ).toEqual([
      [
        [72, 0],
        [0, 72],
      ],
      [
        [108, 0],
        [0, 108],
      ],
    ]);
    const stock = await testApp.dataSource.getRepository(Stock).findOne({
      where: { productId: rice.id, inventoryId: actual.id },
      relations: { transactions: true },
    });
    expect(stock?.transactions?.map(({ quantity }) => quantity)).toEqual([
      4, 6,
    ]);

    const again = await stockIn(id, [
      { inventoryId: actual.id, productId: rice.id, deliveredQuantity: 1 },
    ]);
    expect(again.status).toBe(400);
    expect(again.body.message).toBe('🛑 Purchase order is already delivered');
  });

  it('refuses what the order does not cover and leaves everything unchanged', async () => {
    const store = await createInventoryRow(testApp, 20);
    const rice = await createProductRow(testApp);
    const sugar = await createProductRow(testApp);
    const id = await approvedOrder([
      { productId: rice.id, inventoryId: store.id, quantity: 5 },
    ]);
    const message = async (products: unknown) =>
      (await stockIn(id, products)).body.message as string;

    expect(await message([{ productId: rice.id, deliveredQuantity: 1 }])).toBe(
      '🛑 inventoryId, productId and deliveredQuantity are required',
    );
    expect(
      await message([
        { inventoryId: store.id, productId: sugar.id, deliveredQuantity: 1 },
      ]),
    ).toBe(`🛑 Product ${sugar.id} is not on this purchase order`);
    expect(
      await message([
        { inventoryId: store.id, productId: rice.id, deliveredQuantity: 3 },
        { inventoryId: store.id, productId: rice.id, deliveredQuantity: 3 },
      ]),
    ).toBe(
      `🛑 Received quantity for product ${rice.name} exceeds remaining quantity. Remaining: 5, Received: 6`,
    );
    const unknown = newObjectId();
    const missingInventory = await stockIn(id, [
      { inventoryId: unknown, productId: rice.id, deliveredQuantity: 1 },
    ]);
    expect(missingInventory.status).toBe(404);
    expect(missingInventory.body.message).toBe(
      `🛑 No inventory found with ID: ${unknown}`,
    );
    const tiny = await createInventoryRow(testApp, 2);
    expect(
      await message([
        { inventoryId: tiny.id, productId: rice.id, deliveredQuantity: 3 },
      ]),
    ).toBe('🛑 Insufficient inventory capacity. Available: 2');

    expect(await capacityOf(testApp, store.id)).toBe(20);
    expect(
      await testApp.dataSource
        .getRepository(Stock)
        .countBy({ productId: rice.id }),
    ).toBe(0);
  });

  it('refuses unknown, unapproved and foreign orders', async () => {
    const store = await createInventoryRow(testApp);
    const rice = await createProductRow(testApp);
    const products = [
      { inventoryId: store.id, productId: rice.id, deliveredQuantity: 1 },
    ];

    const unknown = newObjectId();
    const missing = await stockIn(unknown, products);
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe(
      `🛑 No purchase order found with ID: ${unknown}`,
    );

    const id = await approvedOrder([
      { productId: rice.id, inventoryId: store.id, quantity: 5 },
    ]);
    await http()
      .patch(`/api/v1/purchase-orders/cancel/${id}`)
      .set(as(admin.token))
      .send({ status: 'canceled' });
    const canceled = await stockIn(id, products);
    expect(canceled.status).toBe(400);
    expect(canceled.body.message).toBe(
      '🛑 Cannot stock in a purchase order with status: canceled',
    );

    const open = await approvedOrder([
      { productId: rice.id, inventoryId: store.id, quantity: 5 },
    ]);
    const ceo = await createUser(testApp, { role: 'CEO' });
    expect((await stockIn(open, products, ceo.token)).status).toBe(403);
    await saveRow(testApp, UserOrganization, {
      userId: ceo.user.id,
      organizationId,
    });
    expect((await stockIn(open, products, ceo.token)).status).toBe(200);

    const employee = await createUser(testApp, { role: 'employee' });
    expect((await stockIn(open, products, employee.token)).status).toBe(403);
  });
});
