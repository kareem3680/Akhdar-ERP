import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { JournalEntry } from '../src/modules/accounting/journal-entries/journal-entry.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { PurchaseInvoice } from '../src/modules/purchase/purchase-invoices/purchase-invoice.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createSupplierRow, saveRow, tag } from './utils/catalog.js';
import { createOrganizationRow } from './utils/organization.js';
import { createDeliveredPurchaseOrder } from './utils/purchase.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Purchase invoice payments (e2e)', () => {
  let testApp: TestApp;
  let admin: { user: User; token: string };
  let references: { supplierId: string; organizationId: string };
  const http = () => request(testApp.app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  /** An invoice of 5 units at 18 + 14 % tax: 102.6. */
  const invoice = async () => {
    const order = await createDeliveredPurchaseOrder(
      testApp,
      admin.token,
      references,
      5,
    );
    const created = await http()
      .post(`/api/v1/purchase-invoices/${order.id}`)
      .set(as(admin.token))
      .send({});
    expect(created.status).toBe(201);
    return created.body.data._id as string;
  };

  const pay = (id: string, body: object) =>
    http()
      .post(`/api/v1/purchase-invoice-payments/pay/${id}`)
      .set(as(admin.token))
      .send(body);

  const statusOf = async (id: string) =>
    (
      await testApp.dataSource
        .getRepository(PurchaseInvoice)
        .findOneByOrFail({ id })
    ).paymentStatus;

  beforeAll(async () => {
    testApp = await createTestApp();
    admin = await createUser(testApp, { role: 'admin' });
    references = {
      organizationId: (await createOrganizationRow(testApp, admin.user.id)).id,
      supplierId: (await createSupplierRow(testApp, admin.user.id)).id,
    };
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('records payments against the remaining balance and posts each one', async () => {
    await saveRow(testApp, Journal, {
      name: 'Payments',
      journalType: 'invoice/payment',
      code: `J-${tag()}`,
    });
    await saveRow(testApp, Account, {
      name: 'supplier (AP)',
      code: `A-${tag()}`,
      type: 'liability',
    });
    await saveRow(testApp, Account, {
      name: 'cash/bank',
      code: `A-${tag()}`,
      type: 'asset',
    });
    const id = await invoice();
    const entries = testApp.dataSource.getRepository(JournalEntry);
    const before = await entries.count();

    const first = await pay(id, { amount: '50', paymentMethod: 'bank' });
    expect(first.status).toBe(201);
    expect(first.body).toEqual({
      message: 'Payment recorded successfully',
      data: {
        _id: expect.any(String),
        supplier: references.supplierId,
        invoice: id,
        amount: 50,
        remainingAmount: expect.closeTo(52.6, 6),
        paymentMethod: 'bank',
        paymentDate: expect.any(String),
        notes: '',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
    expect(await statusOf(id)).toBe('partial');

    const over = await pay(id, { amount: 60 });
    expect(over.status).toBe(400);
    expect(over.body.message).toBe(
      '🛑 Payment amount exceeds remaining balance',
    );

    const rest = await pay(id, { amount: 52.6 });
    expect(rest.body.data).toMatchObject({
      paymentMethod: 'cash',
      remainingAmount: 0,
    });
    expect(await statusOf(id)).toBe('paid');
    expect(await entries.count()).toBe(before + 2);

    const list = await http()
      .get(`/api/v1/purchase-invoice-payments/${id}`)
      .set(as(admin.token));
    expect(list.status).toBe(200);
    expect(list.body).toMatchObject({
      message: 'Payments retrieved successfully',
      results: 2,
    });
    expect(list.body.data[0]).toMatchObject({
      supplier: { _id: references.supplierId, name: expect.any(String) },
      invoice: {
        _id: id,
        invoiceNumber: expect.any(String),
        totalPayment: expect.closeTo(102.6, 6),
        paymentStatus: 'paid',
        supplier: { _id: references.supplierId, name: expect.any(String) },
      },
    });

    const stats = await http()
      .get(`/api/v1/purchase-invoice-payments/stats/${id}`)
      .set(as(admin.token));
    expect(stats.body).toEqual({
      message: 'Payment statistics retrieved successfully',
      data: {
        totalAmount: expect.closeTo(102.6, 6),
        totalPaid: expect.closeTo(102.6, 6),
        remainingBalance: expect.closeTo(0, 6),
        paymentCount: 2,
        paymentStatus: 'paid',
        lastPaymentDate: expect.any(String),
        lastPaymentAmount: expect.closeTo(52.6, 6),
      },
    });
  });

  it('never lets concurrent payments exceed the balance', async () => {
    const id = await invoice();
    const responses = await Promise.all([
      pay(id, { amount: 60 }),
      pay(id, { amount: 60 }),
    ]);
    expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual(
      [201, 400],
    );
  });

  it('answers the legacy validation errors and unknown invoices', async () => {
    const id = await invoice();
    const invalid = await pay(id, {
      amount: 0.5,
      paymentMethod: 'cheque',
      notes: 'n'.repeat(501),
    });
    expect(
      (invalid.body.errors as { msg: string }[]).map(({ msg }) => msg),
    ).toEqual([
      'Amount must be a positive number',
      'Invalid payment method',
      'Notes must not exceed 500 characters',
    ]);
    expect(
      ((await pay(id, {})).body.errors as { msg: string }[]).map(
        ({ msg }) => msg,
      ),
    ).toContain('Amount is required');

    const unknown = newObjectId();
    for (const path of [`pay/${unknown}`, unknown, `stats/${unknown}`]) {
      const response = path.startsWith('pay')
        ? await http()
            .post(`/api/v1/purchase-invoice-payments/${path}`)
            .set(as(admin.token))
            .send({ amount: 5 })
        : await http()
            .get(`/api/v1/purchase-invoice-payments/${path}`)
            .set(as(admin.token));
      expect(response.status).toBe(404);
      expect(response.body.message).toBe(
        `🛑 No invoice found with ID: ${unknown}`,
      );
    }

    const ceo = await createUser(testApp, { role: 'CEO' });
    expect(
      (
        await http()
          .post(`/api/v1/purchase-invoice-payments/pay/${id}`)
          .set(as(ceo.token))
          .send({ amount: 5 })
      ).status,
    ).toBe(403);
  });
});
