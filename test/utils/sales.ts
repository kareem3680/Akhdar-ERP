import request from 'supertest';
import { Customer } from '../../src/modules/customer/customers/customer.entity.js';
import { stockStatus } from '../../src/modules/inventory/stocks/stock-status.js';
import { Stock } from '../../src/modules/inventory/stocks/stock.entity.js';
import {
  createInventoryRow,
  createProductRow,
  saveRow,
  tag,
} from './catalog.js';
import type { TestApp } from './test-app.js';

export const createCustomerRow = (testApp: TestApp) =>
  saveRow(testApp, Customer, {
    name: `Customer ${tag()}`,
    email: `customer-${tag()}@example.com`,
    phone: '+201000000000',
    currency: 'EGP',
  });

export function stockUp(
  testApp: TestApp,
  productId: string,
  inventoryId: string,
  quantity: number,
): Promise<Stock> {
  const values = { quantity, minQuantity: 10, maxQuantity: 1000 };
  return saveRow(testApp, Stock, {
    productId,
    inventoryId,
    ...values,
    status: stockStatus(values),
  });
}

export const stockOf = async (
  testApp: TestApp,
  productId: string,
  inventoryId: string,
) =>
  (
    await testApp.dataSource
      .getRepository(Stock)
      .findOneByOrFail({ productId, inventoryId })
  ).quantity;

/**
 * A product priced 20 wholesale stocked with `stock` units in a new inventory (capacity
 * 100), and a sale order of `quantity` of it created through the API.
 */
export async function createSaleOrder(
  testApp: TestApp,
  token: string,
  references: { customerId: string; organizationId: string },
  { quantity = 10, stock = 50 } = {},
) {
  const inventory = await createInventoryRow(testApp, 100);
  const product = await createProductRow(testApp);
  await stockUp(testApp, product.id, inventory.id, stock);
  const response = await request(testApp.app.getHttpServer())
    .post('/api/v1/sale-orders')
    .set({ Authorization: `Bearer ${token}` })
    .send({
      ...references,
      products: [
        {
          productId: product.id,
          inventoryId: inventory.id,
          quantity,
          wholesalePrice: 20,
          retailPrice: 25,
        },
      ],
      expectedDeliveryDate: new Date(Date.now() + 864e5).toISOString(),
      currency: 'EGP',
    });
  if (response.status !== 201) {
    throw new Error(`sale order not created: ${JSON.stringify(response.body)}`);
  }
  return {
    order: response.body.data as {
      id: string;
      invoiceNumber: string;
      totalAmount: number;
    },
    productId: product.id,
    inventoryId: inventory.id,
  };
}
