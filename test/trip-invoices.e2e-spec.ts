import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { JournalEntryLine } from '../src/modules/accounting/journal-entries/journal-entry-line.entity.js';
import { JournalEntry } from '../src/modules/accounting/journal-entries/journal-entry.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import { TripInvoice } from '../src/modules/accounting/trip-invoices/trip-invoice.entity.js';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { SaleOrderInTrip } from '../src/modules/sales/sale-orders-in-trip/sale-order-in-trip.entity.js';
import { saveRow } from './utils/catalog.js';
import { createCustomerRow } from './utils/sales.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Trip invoices (e2e)', () => {
  let testApp: TestApp;
  let admin: { user: User; token: string };
  let customerId: string;
  const http = () => request(testApp.app.getHttpServer());
  const as = (token = admin.token) => ({ Authorization: `Bearer ${token}` });

  const order = () =>
    saveRow(testApp, SaleOrderInTrip, {
      customerId,
      orderDate: new Date(),
      orderNumber: 42,
      total: 150,
    });

  beforeAll(async () => {
    testApp = await createTestApp();
    admin = await createUser(testApp, { role: 'admin' });
    customerId = (await createCustomerRow(testApp)).id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('invoices a sale order once and writes the sales entry', async () => {
    const journal = await saveRow(testApp, Journal, {
      name: 'Sales',
      journalType: 'sales',
      code: 'SAL',
    });
    const revenue = await saveRow(testApp, Account, {
      name: 'sales-revenue',
      type: 'revenue',
      code: 'REV-1',
    });
    const cash = await saveRow(testApp, Account, {
      name: 'cash/bank',
      type: 'asset',
      code: 'CASH-1',
    });
    const sale = await order();

    const [first, second] = await Promise.all([
      http().post(`/api/v1/trip-invoices/${sale.id}`).set(as()),
      http().post(`/api/v1/trip-invoices/${sale.id}`).set(as()),
    ]);
    const created = [first, second].find(({ status }) => status === 201);
    const refused = [first, second].find(({ status }) => status === 400);
    expect(created?.body).toEqual({
      message: 'Trip invoice created successfully',
      data: { id: expect.any(String), saleOrderId: sale.id },
    });
    expect(refused?.body.message).toBe(
      '🛑 Invoice already exists for this sale order',
    );
    expect(
      await testApp.dataSource
        .getRepository(TripInvoice)
        .countBy({ saleOrderId: sale.id }),
    ).toBe(1);

    const entry = await testApp.dataSource
      .getRepository(JournalEntry)
      .findOneByOrFail({ journalId: journal.id });
    const lines = await testApp.dataSource
      .getRepository(JournalEntryLine)
      .find({
        where: { journalEntryId: entry.id },
        order: { position: 'ASC' },
      });
    expect(
      lines.map(({ accountId, debit, credit, description }) => ({
        accountId,
        debit,
        credit,
        description,
      })),
    ).toEqual([
      {
        accountId: revenue.id,
        debit: 0,
        credit: 150,
        description: 'Income from sale order #42',
      },
      {
        accountId: cash.id,
        debit: 150,
        credit: 0,
        description: 'Receivable from customer for order #42',
      },
    ]);

    const list = await http().get('/api/v1/trip-invoices').set(as());
    expect(list.status).toBe(200);
    expect(list.body.message).toBe('Trip invoices fetched successfully');
    expect(list.body.data).toContainEqual({
      id: created?.body.data.id,
      saleOrderId: {
        _id: sale.id,
        orderNumber: 42,
        total: 150,
        orderDate: expect.any(String),
      },
    });
  });

  it('answers 404 for an unknown sale order and 400 for a malformed id', async () => {
    const missing = await http()
      .post(`/api/v1/trip-invoices/${customerId}`)
      .set(as());
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe('🛑 Sale order not found');

    const malformed = await http().post('/api/v1/trip-invoices/nope').set(as());
    expect(malformed.status).toBe(400);
    expect(malformed.body.errors[0].msg).toBe('Invalid sale order ID format');
  });
});
