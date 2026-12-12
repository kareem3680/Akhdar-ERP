import { randomBytes, randomInt } from 'node:crypto';
import { Inventory } from '../../src/modules/inventory/inventories/inventory.entity.js';
import { Supplier } from '../../src/modules/inventory/suppliers/supplier.entity.js';
import { Category } from '../../src/modules/product/categories/category.entity.js';
import { Product } from '../../src/modules/product/products/product.entity.js';
import type { TestApp } from './test-app.js';

export const tag = () => randomBytes(5).toString('hex');

/** Inserts a row through the entity's repository (so its id is generated). */
export function saveRow<T extends object>(
  testApp: TestApp,
  entity: new () => T,
  values: Partial<T>,
): Promise<T> {
  const repository = testApp.dataSource.getRepository(entity);
  return repository.save(repository.create(values as T));
}

export const createInventoryRow = (testApp: TestApp, capacity = 100) =>
  saveRow(testApp, Inventory, {
    name: `Store ${tag()}`,
    location: 'Mansoura',
    capacity,
  });

export async function createProductRow(
  testApp: TestApp,
  overrides: Partial<Product> = {},
): Promise<Product> {
  const category = await saveRow(testApp, Category, {
    category: `Cat ${tag()}`,
  });
  return saveRow(testApp, Product, {
    name: `Rice ${tag()}`,
    code: `R-${tag()}`,
    wholesalePrice: 20,
    retailPrice: 25,
    tax: 0,
    categoryId: category.id,
    ...overrides,
  });
}

export const createSupplierRow = (testApp: TestApp, createdById: string) =>
  saveRow(testApp, Supplier, {
    name: `Supplier ${tag()}`,
    address: 'Cairo Street 1',
    phone: `+2010${randomInt(10_000_000, 99_999_999)}`,
    createdById,
  });

export const capacityOf = async (testApp: TestApp, id: string) =>
  (await testApp.dataSource.getRepository(Inventory).findOneByOrFail({ id }))
    .capacity;
