import request from 'supertest';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { UserOrganization } from '../src/modules/organization/organizations/user-organization.entity.js';
import { PurchaseInvoice } from '../src/modules/purchase/purchase-invoices/purchase-invoice.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import {
  createInventoryRow,
  createProductRow,
  createSupplierRow,
  saveRow,
} from './utils/catalog.js';
import { createOrganizationRow } from './utils/organization.js';
import { createDeliveredPurchaseOrder } from './utils/purchase.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Purchase invoices (e2e)', () => {
  let testApp: TestApp;
  let admin: { user: User; token: string };
  let references: { supplierId: string; organizationId: string };
  const http = () => request(testApp.app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  const delivered = () =>
    createDeliveredPurchaseOrder(testApp, admin.token, references);

  const invoice = async (orderId: string, body: object = {}) => {
    const response = await http()
      .post(`/api/v1/purchase-invoices/${orderId}`)
      .set(as(admin.token))
      .send(body);
    expect(response.status).toBe(201);
    return response.body.data as { _id: string };
  };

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

  it('invoices a delivered order at its net prices plus 14 % tax', async () => {
    const order = await delivered();
    const response = await http()
      .post(`/api/v1/purchase-invoices/${order.id}`)
      .set(as(admin.token))
      .send({ notes: 'first batch' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      message: 'Invoice created successfully',
      data: {
        _id: expect.any(String),
        invoiceNumber: order.invoiceNumber,
        purchaseOrderId: order.id,
        supplier: references.supplierId,
        organization: references.organizationId,
        products: [
          {
            _id: expect.any(String),
            product: order.productId,
            code: expect.any(String),
            deliveredQuantity: 10,
            quantity: 10,
            wholesalePrice: 20,
            retailPrice: 30,
            total: expect.closeTo(205.2, 6),
            tax: 0.14,
            inventory: expect.any(String),
          },
        ],
        paymentStatus: 'unpaid',
        notes: 'first batch',
        totalPayment: expect.closeTo(205.2, 6),
        dueDate: expect.any(String),
        status: 'pending',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
    const due = new Date(response.body.data.dueDate as string).getTime();
    expect(Math.abs(due - (Date.now() + 30 * 864e5))).toBeLessThan(60_000);

    const twice = await http()
      .post(`/api/v1/purchase-invoices/${order.id}`)
      .set(as(admin.token))
      .send({});
    expect(twice.status).toBe(409);
    expect(twice.body.message).toBe(
      '🛑 An invoice already exists for this purchase order',
    );
  });

  it('refuses unknown and undelivered orders', async () => {
    const unknown = newObjectId();
    const missing = await http()
      .post(`/api/v1/purchase-invoices/${unknown}`)
      .set(as(admin.token))
      .send({});
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe(
      `🛑 No purchase order found with ID: ${unknown}`,
    );

    const inventory = await createInventoryRow(testApp);
    const product = await createProductRow(testApp);
    const draft = await http()
      .post('/api/v1/purchase-orders')
      .set(as(admin.token))
      .send({
        ...references,
        products: [
          {
            productId: product.id,
            inventoryId: inventory.id,
            quantity: 2,
            wholesalePrice: 20,
            retailPrice: 25,
          },
        ],
        expectedDeliveryDate: new Date(Date.now() + 864e5).toISOString(),
        currency: 'EGP',
      });
    const undelivered = await http()
      .post(`/api/v1/purchase-invoices/${draft.body.data.id as string}`)
      .set(as(admin.token))
      .send({});
    expect(undelivered.status).toBe(400);
    expect(undelivered.body.message).toBe(
      '🛑 Cannot generate invoice for undelivered purchase order',
    );

    const invalid = await http()
      .post('/api/v1/purchase-invoices/abc')
      .set(as(admin.token))
      .send({ notes: 5 });
    expect(invalid.status).toBe(400);
    expect(
      (invalid.body.errors as { msg: string }[]).map(({ msg }) => msg),
    ).toContain('Invalid purchase order ID format');
  });

  it('reads one populated, lists them and keeps them inside organizations', async () => {
    const order = await delivered();
    const created = await invoice(order.id);

    const read = await http()
      .get(`/api/v1/purchase-invoices/${created._id}`)
      .set(as(admin.token));
    expect(read.status).toBe(200);
    expect(read.body.message).toBe('Invoice retrieved successfully');
    expect(read.body.data).toMatchObject({
      purchaseOrderId: { _id: order.id, status: 'delivered' },
      supplier: { _id: references.supplierId, name: expect.any(String) },
      organization: {
        _id: references.organizationId,
        tradeName: expect.any(String),
      },
      products: [
        {
          product: {
            _id: order.productId,
            name: expect.any(String),
            code: expect.any(String),
          },
        },
      ],
    });

    const list = await http()
      .get('/api/v1/purchase-invoices')
      .query({ fields: 'invoiceNumber', limit: 1000 })
      .set(as(admin.token));
    expect(list.body.message).toBe('Invoices fetched successfully');
    expect(list.body.data).toContainEqual({
      _id: created._id,
      invoiceNumber: order.invoiceNumber,
    });

    const ceo = await createUser(testApp, { role: 'CEO' });
    expect(
      (
        await http()
          .get(`/api/v1/purchase-invoices/${created._id}`)
          .set(as(ceo.token))
      ).status,
    ).toBe(403);
    expect(
      (await http().get('/api/v1/purchase-invoices').set(as(ceo.token))).body
        .results,
    ).toBe(0);
    await saveRow(testApp, UserOrganization, {
      userId: ceo.user.id,
      organizationId: references.organizationId,
    });
    expect(
      (
        await http()
          .get(`/api/v1/purchase-invoices/${created._id}`)
          .set(as(ceo.token))
      ).status,
    ).toBe(200);
  });

  it('updates only the validated fields and protects paid invoices', async () => {
    const order = await delivered();
    const created = await invoice(order.id);

    const updated = await http()
      .patch(`/api/v1/purchase-invoices/${created._id}`)
      .set(as(admin.token))
      .send({
        status: 'approved',
        notes: 'checked',
        dueDate: '2030-01-01',
        totalPayment: 1,
        supplier: newObjectId(),
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      status: 'approved',
      notes: 'checked',
      totalPayment: expect.closeTo(205.2, 6),
      supplier: references.supplierId,
    });

    const invalid = await http()
      .patch(`/api/v1/purchase-invoices/${created._id}`)
      .set(as(admin.token))
      .send({ paymentStatus: 'done', status: 'x', dueDate: 'soon' });
    expect(
      (invalid.body.errors as { msg: string }[]).map(({ msg }) => msg),
    ).toEqual([
      'Invalid payment status',
      'Invalid status',
      'Due date must be in valid format',
    ]);

    await http()
      .patch(`/api/v1/purchase-invoices/${created._id}`)
      .set(as(admin.token))
      .send({ paymentStatus: 'paid' });
    const reopen = await http()
      .patch(`/api/v1/purchase-invoices/${created._id}`)
      .set(as(admin.token))
      .send({ paymentStatus: 'partial' });
    expect(reopen.status).toBe(400);
    expect(reopen.body.message).toBe('🛑 Cannot change status of paid invoice');

    const paidDelete = await http()
      .delete(`/api/v1/purchase-invoices/${created._id}`)
      .set(as(admin.token));
    expect(paidDelete.status).toBe(400);
    expect(paidDelete.body.message).toBe('🛑 Cannot delete paid invoice');
  });

  it('deletes an unpaid invoice', async () => {
    const order = await delivered();
    const created = await invoice(order.id);
    const deleted = await http()
      .delete(`/api/v1/purchase-invoices/${created._id}`)
      .set(as(admin.token));
    expect(deleted.status).toBe(204);
    expect(
      await testApp.dataSource
        .getRepository(PurchaseInvoice)
        .existsBy({ id: created._id }),
    ).toBe(false);

    const missing = await http()
      .delete(`/api/v1/purchase-invoices/${created._id}`)
      .set(as(admin.token));
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe(
      `🛑 No invoice found with ID: ${created._id}`,
    );
  });
});
