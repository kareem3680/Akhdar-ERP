import request from 'supertest';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { UserOrganization } from '../src/modules/organization/organizations/user-organization.entity.js';
import { saveRow } from './utils/catalog.js';
import { createOrganizationRow } from './utils/organization.js';
import { createCustomerRow, createSaleOrder } from './utils/sales.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Sale invoices (e2e)', () => {
  let testApp: TestApp;
  let admin: { user: User; token: string };
  let member: { user: User; token: string };
  let outsider: { user: User; token: string };
  let references: { customerId: string; organizationId: string };
  const http = () => request(testApp.app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  const invoice = (saleOrderId: string, body: object = {}) =>
    http()
      .post(`/api/v1/sale-invoices/${saleOrderId}`)
      .set(as(member.token))
      .send(body);
  const orderStatus = async (id: string) =>
    (await http().get(`/api/v1/sale-orders/${id}`).set(as(admin.token))).body
      .data.status as string;

  beforeAll(async () => {
    testApp = await createTestApp();
    admin = await createUser(testApp, { role: 'admin' });
    member = await createUser(testApp, { role: 'employee' });
    outsider = await createUser(testApp, { role: 'employee' });
    references = {
      customerId: (await createCustomerRow(testApp)).id,
      organizationId: (await createOrganizationRow(testApp, admin.user.id)).id,
    };
    await saveRow(testApp, UserOrganization, {
      userId: member.user.id,
      organizationId: references.organizationId,
    });
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('invoices what the order totals and marks the order invoiced', async () => {
    const { order } = await createSaleOrder(testApp, member.token, references);
    await http()
      .patch(`/api/v1/sale-orders/${order.id}`)
      .set(as(member.token))
      .send({ shippingCost: 15 });

    const response = await invoice(order.id, { notes: 'first' });
    expect(response.status).toBe(201);
    expect(response.body.message).toBe('Sale invoice created successfully');
    expect(response.body.data).toEqual(
      expect.objectContaining({
        invoiceNumber: order.invoiceNumber,
        saleOrderId: order.id,
        totalPayment: 215,
        amountPaid: 0,
        amountDue: 215,
        paymentStatus: 'unpaid',
        status: 'pending',
        notes: 'first',
        paymentHistory: [],
      }),
    );
    expect(response.body.data.products[0]).toEqual(
      expect.objectContaining({ quantity: 10, total: 200 }),
    );
    expect(await orderStatus(order.id)).toBe('invoiced');

    const twice = await invoice(order.id);
    expect(twice.status).toBe(400);
    expect(twice.body.errors).toEqual([
      expect.objectContaining({
        path: 'saleOrderId',
        location: 'params',
        msg: 'Invoice already exists for this sale order',
      }),
    ]);
  });

  it('refuses canceled orders, unknown orders and other organizations', async () => {
    const { order } = await createSaleOrder(testApp, member.token, references);
    await http()
      .patch(`/api/v1/sale-orders/cancel/${order.id}`)
      .set(as(member.token))
      .send({ status: 'canceled' });
    const canceled = await invoice(order.id);
    expect(canceled.status).toBe(400);
    expect(canceled.body.message).toBe(
      'Cannot invoice a sale order with status: canceled',
    );

    const unknown = await invoice('507f1f77bcf86cd799439011');
    expect(unknown.status).toBe(400);
    expect(unknown.body.errors[0].msg).toBe('Sale order not found');

    const other = await createSaleOrder(testApp, member.token, references);
    const foreign = await http()
      .post(`/api/v1/sale-invoices/${other.order.id}`)
      .set(as(outsider.token));
    expect(foreign.status).toBe(403);
  });

  it('records payments against what is due, then refuses overpayment', async () => {
    const { order } = await createSaleOrder(testApp, member.token, references);
    const id = (await invoice(order.id)).body.data.id as string;
    const pay = (amount: unknown) =>
      http()
        .post(`/api/v1/sale-invoices/payments/${id}`)
        .set(as(member.token))
        .send({ amount });

    const first = await pay('150');
    expect(first.status).toBe(200);
    expect(first.body.message).toBe('Payment recorded successfully');
    expect(first.body.data).toEqual(
      expect.objectContaining({
        amountPaid: 150,
        amountDue: 50,
        paymentStatus: 'partial',
        status: 'in-progress',
      }),
    );

    const over = await pay(60);
    expect(over.status).toBe(400);
    expect(over.body.message).toBe('Payment amount exceeds amount due');

    const invalid = await pay('abc');
    expect(invalid.status).toBe(400);
    expect(invalid.body.message).toBe('Payment amount must be positive');

    const rest = await pay(50);
    expect(rest.body.data).toEqual(
      expect.objectContaining({
        amountPaid: 200,
        amountDue: 0,
        paymentStatus: 'paid',
        status: 'completed',
      }),
    );

    const removed = await http()
      .delete(`/api/v1/sale-invoices/${id}`)
      .set(as(admin.token));
    expect(removed.status).toBe(400);
    expect(removed.body.message).toBe('Cannot delete paid invoice');
  });

  it('updates the validated fields only, keeping the amounts consistent', async () => {
    const { order } = await createSaleOrder(testApp, member.token, references);
    const created = (await invoice(order.id)).body.data;
    const update = (body: object) =>
      http()
        .patch(`/api/v1/sale-invoices/${created.id}`)
        .set(as(member.token))
        .send(body);

    const response = await update({
      amountPaid: 80,
      totalPayment: 1,
      invoiceNumber: 'FORGED',
    });
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(
      expect.objectContaining({
        invoiceNumber: created.invoiceNumber,
        totalPayment: 200,
        amountPaid: 80,
        amountDue: 120,
        paymentStatus: 'partial',
      }),
    );

    const exceeds = await update({ amountPaid: 201 });
    expect(exceeds.status).toBe(400);
    expect(exceeds.body.message).toBe(
      'Amount paid cannot exceed total payment',
    );

    const past = await update({ dueDate: '2020-01-01' });
    expect(past.status).toBe(400);
    expect(past.body.errors[0].msg).toBe('Due date must be in the future');
  });

  it('soft deletes an invoice, reopens its order, and allows invoicing it again', async () => {
    const { order } = await createSaleOrder(testApp, member.token, references);
    const first = (await invoice(order.id)).body.data;

    const employee = await http()
      .delete(`/api/v1/sale-invoices/${first.id}`)
      .set(as(member.token));
    expect(employee.status).toBe(403);

    const removed = await http()
      .delete(`/api/v1/sale-invoices/${first.id}`)
      .set(as(admin.token));
    expect(removed.status).toBe(204);
    expect(await orderStatus(order.id)).toBe('pending');
    const gone = await http()
      .get(`/api/v1/sale-invoices/${first.id}`)
      .set(as(admin.token));
    expect(gone.status).toBe(404);

    const again = await invoice(order.id);
    expect(again.status).toBe(201);
    expect(again.body.data.invoiceNumber).toMatch(/^INV-\d{4}-\d{5}$/);
  });

  it('lists and reads invoices within the user organizations', async () => {
    const { order } = await createSaleOrder(testApp, member.token, references);
    const created = (await invoice(order.id)).body.data;

    const list = await http()
      .get(`/api/v1/sale-invoices?customer=${references.customerId}`)
      .set(as(member.token));
    expect(list.status).toBe(200);
    expect(
      (list.body.data as { id: string }[]).map((item) => item.id),
    ).toContain(created.id);
    expect(
      (await http().get('/api/v1/sale-invoices').set(as(outsider.token))).body
        .data,
    ).toEqual([]);

    const read = await http()
      .get(`/api/v1/sale-invoices/${created.id}`)
      .set(as(member.token));
    expect(read.status).toBe(200);
    expect(read.body.data.customer.name).toMatch(/^Customer /);
    expect(read.body.data.saleOrderId).toEqual(
      expect.objectContaining({ _id: order.id, status: 'invoiced' }),
    );
    const forbidden = await http()
      .get(`/api/v1/sale-invoices/${created.id}`)
      .set(as(outsider.token));
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.message).toBe('Unauthorized to access this invoice');
  });
});
