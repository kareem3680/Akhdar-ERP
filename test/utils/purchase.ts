import request from 'supertest';
import { createInventoryRow, createProductRow } from './catalog.js';
import type { TestApp } from './test-app.js';

/**
 * Creates an order through the API (one product, `quantity` units at 20 less 10 %, so
 * 18 a unit), approves it and delivers everything, as an admin would.
 */
export async function createDeliveredPurchaseOrder(
  testApp: TestApp,
  token: string,
  references: { supplierId: string; organizationId: string },
  quantity = 10,
): Promise<{ id: string; invoiceNumber: string; productId: string }> {
  const http = () => request(testApp.app.getHttpServer());
  const auth = { Authorization: `Bearer ${token}` };
  const inventory = await createInventoryRow(testApp, 1000);
  const product = await createProductRow(testApp, { retailPrice: 30 });
  const created = await http()
    .post('/api/v1/purchase-orders')
    .set(auth)
    .send({
      ...references,
      products: [
        {
          productId: product.id,
          inventoryId: inventory.id,
          quantity,
          wholesalePrice: 20,
          retailPrice: 25,
          discount: 10,
        },
      ],
      expectedDeliveryDate: new Date(Date.now() + 864e5).toISOString(),
      currency: 'EGP',
    });
  if (created.status !== 201) {
    throw new Error(`order not created: ${JSON.stringify(created.body)}`);
  }
  const { id, invoiceNumber } = created.body.data as {
    id: string;
    invoiceNumber: string;
  };
  await http()
    .patch(`/api/v1/purchase-orders/approve/${id}`)
    .set(auth)
    .send({ status: 'approved' });
  const delivered = await http()
    .patch(`/api/v1/purchase-orders/deliver/${id}`)
    .set(auth)
    .send({ deliveredQuantities: [quantity] });
  if (delivered.body.data?.status !== 'delivered') {
    throw new Error(`order not delivered: ${JSON.stringify(delivered.body)}`);
  }
  return { id, invoiceNumber, productId: product.id };
}
