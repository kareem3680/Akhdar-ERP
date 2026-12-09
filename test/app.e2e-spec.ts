import request from 'supertest';
import { DataSource } from 'typeorm';
import { allEntities } from './utils/all-entities.js';
import { createTestApp, type TestApp } from './utils/test-app.js';

describe('Application (e2e)', () => {
  let testApp: TestApp;
  const server = () => testApp.app.getHttpServer();

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('GET / answers the legacy welcome message', async () => {
    const response = await request(server()).get('/').expect(200);
    expect(response.body).toEqual({
      message: 'Welcome to Akhdar-ERP Back-End API 🚀',
    });
  });

  it('GET /health answers without touching the database', async () => {
    await request(server()).get('/health').expect(200, { status: 'ok' });
  });

  it('GET /ready checks the database', async () => {
    const response = await request(server()).get('/ready').expect(200);
    expect(response.body.info.database.status).toBe('up');
  });

  it('answers unknown routes with the legacy 404 body', async () => {
    const response = await request(server())
      .get('/api/v1/nothing-here?x=1')
      .expect(404);
    expect(response.body).toEqual({
      status: 'fail',
      message: '🛑 Can not find this route: /api/v1/nothing-here?x=1',
    });
  });

  it('echoes a well-formed X-Request-Id and assigns one otherwise', async () => {
    const echoed = await request(server())
      .get('/health')
      .set('X-Request-Id', 'abc-123');
    expect(echoed.headers['x-request-id']).toBe('abc-123');
    const assigned = await request(server())
      .get('/health')
      .set('X-Request-Id', 'bad id with spaces');
    expect(assigned.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('sets security headers', async () => {
    const response = await request(server()).get('/health');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('rejects bodies over the legacy 350kb limit', async () => {
    const response = await request(server())
      .post('/api/v1/nothing-here')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ blob: 'x'.repeat(360 * 1024) }));
    expect(response.status).toBe(413);
  });

  it('applies every migration and leaves no drift between entities and schema', async () => {
    const entities = allEntities();
    expect(entities).toHaveLength(41);
    const schema = new DataSource({
      ...testApp.dataSource.options,
      entities,
      migrationsRun: false,
    });
    await schema.initialize();
    try {
      const pending = await schema.driver.createSchemaBuilder().log();
      expect(pending.upQueries.map((query) => query.query)).toEqual([]);
    } finally {
      await schema.destroy();
    }
  });
});
