import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { Product } from '../src/modules/product/products/product.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const tag = () => randomBytes(5).toString('hex');

describe('Categories and products (e2e)', () => {
  let testApp: TestApp;
  let adminToken: string;
  let employeeToken: string;
  const http = () => request(testApp.app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  const createCategory = async () => {
    const response = await http()
      .post('/api/v1/categories')
      .set(as(adminToken))
      .send({ category: `Cat ${tag()}` });
    expect(response.status).toBe(201);
    return response.body.data as { id: string; category: string };
  };

  const productBody = (category: string, overrides = {}) => ({
    name: 'Olive Oil',
    code: `OIL-${tag()}`,
    wholesalePrice: 40,
    retailPrice: 55,
    tax: 14,
    category,
    unit: 3,
    ...overrides,
  });

  const createProduct = async (category: string, overrides = {}) => {
    const response = await http()
      .post('/api/v1/products')
      .set(as(adminToken))
      .send(productBody(category, overrides));
    expect(response.status).toBe(201);
    return response.body.data as { id: string; code: string; img: string[] };
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    adminToken = (await createUser(testApp, { role: 'admin' })).token;
    employeeToken = (await createUser(testApp, { role: 'employee' })).token;
  });

  afterAll(async () => {
    await testApp.close();
  });

  describe('categories', () => {
    it('creates, reads publicly, renames and deletes a category', async () => {
      const name = `Oils ${tag()}`;
      const created = await http()
        .post('/api/v1/categories')
        .set(as(adminToken))
        .send({ category: `  ${name} ` });
      expect(created.status).toBe(201);
      expect(created.body).toEqual({
        message: 'Category created successfully',
        data: {
          id: expect.any(String),
          category: name,
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      });
      const id = created.body.data.id as string;

      const publicRead = await http().get(`/api/v1/categories/${id}`);
      expect(publicRead.status).toBe(200);
      expect(publicRead.body.message).toBe('Category retrieved successfully');

      const renamed = await http()
        .patch(`/api/v1/categories/${id}`)
        .set(as(adminToken))
        .send({ category: `${name} 2` });
      expect(renamed.status).toBe(200);
      expect(renamed.body.data.category).toBe(`${name} 2`);

      const deleted = await http()
        .delete(`/api/v1/categories/${id}`)
        .set(as(adminToken));
      expect(deleted.status).toBe(204);

      const missing = await http().get(`/api/v1/categories/${id}`);
      expect(missing.status).toBe(404);
      expect(missing.body.message).toBe(`🛑 No document for this ID: ${id}`);
    });

    it('refuses duplicates, short names and non-admins', async () => {
      const existing = await createCategory();
      const duplicate = await http()
        .post('/api/v1/categories')
        .set(as(adminToken))
        .send({ category: existing.category });
      expect(duplicate.status).toBe(400);
      expect(duplicate.body.message).toBe('🛑 Category already exists');

      const other = await createCategory();
      const renameToTaken = await http()
        .patch(`/api/v1/categories/${other.id}`)
        .set(as(adminToken))
        .send({ category: existing.category });
      expect(renameToTaken.status).toBe(400);

      const short = await http()
        .post('/api/v1/categories')
        .set(as(adminToken))
        .send({ category: 'a' });
      expect(short.status).toBe(400);
      expect(short.body.errors[0].msg).toBe(
        'category name must be at least 2 characters',
      );

      const byEmployee = await http()
        .post('/api/v1/categories')
        .set(as(employeeToken))
        .send({ category: `Cat ${tag()}` });
      expect(byEmployee.status).toBe(403);

      const list = await http()
        .get('/api/v1/categories')
        .query({ keyword: existing.category })
        .set(as(employeeToken));
      expect(list.status).toBe(200);
      expect(list.body).toMatchObject({
        message: 'Categories fetched successfully',
        results: 1,
      });
    });

    it('refuses to delete a category still used by products', async () => {
      const category = await createCategory();
      await createProduct(category.id);
      const response = await http()
        .delete(`/api/v1/categories/${category.id}`)
        .set(as(adminToken));
      expect(response.status).toBe(409);
    });
  });

  describe('products', () => {
    it('creates a product with its total and reads it with the category', async () => {
      const category = await createCategory();
      const body = productBody(category.id, { description: '  Extra virgin ' });
      const created = await http()
        .post('/api/v1/products')
        .set(as(adminToken))
        .send({ ...body, total: 1 });
      expect(created.status).toBe(201);
      expect(created.body).toEqual({
        message: 'Product created successfully',
        data: {
          id: expect.any(String),
          name: 'Olive Oil',
          code: body.code,
          wholesalePrice: 40,
          retailPrice: 55,
          tax: 14,
          description: 'Extra virgin',
          category: category.id,
          unit: 3,
          img: [],
          total: 120,
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      });

      const read = await http().get(`/api/v1/products/${created.body.data.id}`);
      expect(read.status).toBe(200);
      expect(read.body.data.category).toEqual({
        _id: category.id,
        category: category.category,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });

    it('uploads images from a multipart request', async () => {
      const category = await createCategory();
      let call = http().post('/api/v1/products').set(as(adminToken));
      for (const [key, value] of Object.entries(productBody(category.id))) {
        call = call.field(key, String(value));
      }
      const response = await call
        .attach('img', PNG, 'a.png')
        .attach('img', PNG, 'b.png');
      expect(response.status).toBe(201);
      expect(response.body.data.img).toHaveLength(2);
      expect(response.body.data.total).toBe(120);
      for (const url of response.body.data.img as string[]) {
        expect(testApp.images.images.get(url)?.folder).toBe('ERP/products');
      }
    });

    it('answers the legacy validation errors', async () => {
      const category = await createCategory();
      const invalid = await http()
        .post('/api/v1/products')
        .set(as(adminToken))
        .send({ wholesalePrice: -1, unit: 1.5, category: 'x' });
      expect(invalid.status).toBe(400);
      expect(
        (invalid.body.errors as { msg: string }[]).map((error) => error.msg),
      ).toEqual(
        expect.arrayContaining([
          'enter product name',
          'enter product code',
          'wholesalePrice must be a positive number',
          'enter product retailPrice',
          'enter tax for product',
          'Invalid Category ID Format',
          'Unit must be a positive integer',
        ]),
      );

      const unknownCategory = await http()
        .post('/api/v1/products')
        .set(as(adminToken))
        .send(productBody(newObjectId()));
      expect(unknownCategory.status).toBe(400);
      expect(unknownCategory.body.errors[0]).toMatchObject({
        path: 'category',
        msg: 'Category not found',
      });

      const existing = await createProduct(category.id);
      const before = testApp.images.images.size;
      let call = http().post('/api/v1/products').set(as(adminToken));
      for (const [key, value] of Object.entries(
        productBody(category.id, { code: existing.code }),
      )) {
        call = call.field(key, String(value));
      }
      const duplicate = await call.attach('img', PNG, 'a.png');
      expect(duplicate.status).toBe(400);
      expect(duplicate.body.message).toBe('Product code already exists');
      expect(testApp.images.images.size).toBe(before);
    });

    it('updates fields, recomputes the total and replaces images', async () => {
      const category = await createCategory();
      let call = http().post('/api/v1/products').set(as(adminToken));
      for (const [key, value] of Object.entries(productBody(category.id))) {
        call = call.field(key, String(value));
      }
      const created = (await call.attach('img', PNG, 'a.png')).body.data as {
        id: string;
        img: string[];
      };

      const priced = await http()
        .patch(`/api/v1/products/${created.id}`)
        .set(as(adminToken))
        .send({ unit: 10, img: ['https://example.com/ignored.png'] });
      expect(priced.status).toBe(200);
      expect(priced.body).toMatchObject({
        message: 'Product updated successfully',
        data: { unit: 10, total: 400, img: created.img },
      });

      const repriced = await http()
        .patch(`/api/v1/products/${created.id}`)
        .set(as(adminToken))
        .field('wholesalePrice', '50')
        .attach('img', PNG, 'new.png');
      expect(repriced.status).toBe(200);
      expect(repriced.body.data.total).toBe(500);
      expect(repriced.body.data.img).toHaveLength(1);
      expect(repriced.body.data.img[0]).not.toBe(created.img[0]);
      expect(testApp.images.deleted).toContain(created.img[0]);

      const missing = await http()
        .patch(`/api/v1/products/${newObjectId()}`)
        .set(as(adminToken))
        .send({ name: 'Nothing' });
      expect(missing.status).toBe(404);
      expect(missing.body.message).toBe('Product not found');
    });

    it('lists products, by category too, and deletes them with their images', async () => {
      const category = await createCategory();
      const first = await createProduct(category.id, {
        img: [
          'https://res.cloudinary.com/test/image/upload/v1/ERP/products/x.png',
        ],
      });
      const second = await createProduct(category.id);

      const list = await http()
        .get('/api/v1/products')
        .query({ category: category.id })
        .set(as(employeeToken));
      expect(list.status).toBe(200);
      expect(list.body).toMatchObject({
        message: 'Products fetched successfully',
        results: 2,
      });

      const byColumn = await http()
        .get('/api/v1/products')
        .query({ categoryId: category.id })
        .set(as(employeeToken));
      expect(byColumn.body.results).toBe(2);

      const byCategory = await http()
        .get(`/api/v1/products/${category.id}/products`)
        .set(as(employeeToken));
      expect(byCategory.status).toBe(200);
      expect(byCategory.body).toMatchObject({
        message: 'Products by category fetched successfully',
        results: 2,
      });
      expect(
        byCategory.body.data.map((item: { id: string }) => item.id),
      ).toEqual([first.id, second.id]);

      const unknown = await http()
        .get(`/api/v1/products/${newObjectId()}/products`)
        .set(as(employeeToken));
      expect(unknown.status).toBe(404);
      expect(unknown.body.message).toBe('Category not found');

      const deleted = await http()
        .delete(`/api/v1/products/${first.id}`)
        .set(as(adminToken));
      expect(deleted.status).toBe(204);
      expect(testApp.images.deleted).toContain(first.img[0]);
      expect(
        await testApp.dataSource
          .getRepository(Product)
          .existsBy({ id: first.id }),
      ).toBe(false);

      const again = await http()
        .delete(`/api/v1/products/${first.id}`)
        .set(as(adminToken));
      expect(again.status).toBe(404);
      expect(again.body.message).toBe('Product not found');
    });
  });
});
