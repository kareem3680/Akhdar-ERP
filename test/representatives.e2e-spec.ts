import request from 'supertest';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Representatives (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const newUser = async () =>
    (await createUser(testApp, { phone: '01012345678', position: 'Sales' }))
      .user;

  const createRepresentative = async (body: Record<string, unknown> = {}) => {
    const user = await newUser();
    const response = await http()
      .post('/api/v1/representatives')
      .set(auth())
      .send({
        user: user.id,
        region: 'cairo',
        territory: 'Nasr City',
        ...body,
      });
    expect(response.status).toBe(201);
    return { user, data: response.body.data as { id: string } };
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    token = (await createUser(testApp, { role: 'admin' })).token;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates a profile once per user and checks the supervisor', async () => {
    const supervisor = await newUser();
    const { user, data } = await createRepresentative({
      supervisor: supervisor.id,
      commissionRate: '5',
      targetSales: 100000,
    });
    expect(data).toEqual(
      expect.objectContaining({
        user: user.id,
        supervisor: supervisor.id,
        commissionRate: 5,
        targetSales: 100000,
        currentSales: 0,
        active: true,
      }),
    );

    const again = await http()
      .post('/api/v1/representatives')
      .set(auth())
      .send({ user: user.id, region: 'giza', territory: 'Dokki' });
    expect(again.status).toBe(400);
    expect(again.body.message).toBe(
      '🛑 User already has a representative profile',
    );

    const other = await newUser();
    const missing = await http()
      .post('/api/v1/representatives')
      .set(auth())
      .send({
        user: other.id,
        region: 'giza',
        territory: 'Dokki',
        supervisor: newObjectId(),
      });
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe('🛑 Supervisor not found');

    const unknownUser = await http()
      .post('/api/v1/representatives')
      .set(auth())
      .send({ user: newObjectId(), region: 'giza', territory: 'Dokki' });
    expect(unknownUser.status).toBe(404);
    expect(unknownUser.body.message).toBe('🛑 User not found');
  });

  it('answers the legacy field errors', async () => {
    const response = await http()
      .post('/api/v1/representatives')
      .set(auth())
      .send({ region: 'x', commissionRate: 'abc', targetSales: -1 });
    expect(response.status).toBe(400);
    expect(
      (response.body.errors as { msg: string }[]).map((e) => e.msg),
    ).toEqual(
      expect.arrayContaining([
        'User is required',
        'Region must be between 2 and 50 characters',
        'Territory is required',
        'Commission rate must be a number',
        'Commission rate must be between 0 and 100',
        'Target sales must be at least 0',
      ]),
    );
  });

  it('lists and reads profiles with the populated users', async () => {
    const supervisor = await newUser();
    const { user, data } = await createRepresentative({
      supervisor: supervisor.id,
    });

    const list = await http()
      .get(`/api/v1/representatives?limit=1000`)
      .set(auth());
    expect(list.status).toBe(200);
    expect(list.body.message).toBe('Representatives fetched successfully');
    const listed = (list.body.data as { id: string; user: object }[]).find(
      (item) => item.id === data.id,
    );
    expect(listed).toMatchObject({
      user: {
        _id: user.id,
        name: user.name,
        email: user.email,
        phone: '01012345678',
        role: 'employee',
        position: 'Sales',
      },
      supervisor: { _id: supervisor.id, name: supervisor.name },
    });
    expect(listed?.user).not.toHaveProperty('jobId');

    const one = await http()
      .get(`/api/v1/representatives/${data.id}`)
      .set(auth());
    expect(one.status).toBe(200);
    expect(one.body.data.user).toMatchObject({ jobId: user.jobId });
    expect(one.body.data.user).not.toHaveProperty('passwordHash');
  });

  it('updates, reports statistics and deletes', async () => {
    const { data } = await createRepresentative({ targetSales: 1000 });

    const updated = await http()
      .patch(`/api/v1/representatives/${data.id}`)
      .set(auth())
      .send({ commissionRate: 7, territory: 'New Cairo', user: newObjectId() });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      commissionRate: 7,
      territory: 'New Cairo',
    });

    const stats = await http().get('/api/v1/representatives/stats').set(auth());
    expect(stats.status).toBe(200);
    expect(stats.body.data).toEqual({
      totalRepresentatives: expect.any(Number),
      activeRepresentatives: expect.any(Number),
      totalTargetSales: expect.any(Number),
      totalCurrentSales: expect.any(Number),
      avgCommissionRate: expect.any(Number),
    });
    expect(stats.body.data.totalTargetSales).toBeGreaterThanOrEqual(1000);

    const deleted = await http()
      .delete(`/api/v1/representatives/${data.id}`)
      .set(auth());
    expect(deleted.status).toBe(204);
    const gone = await http()
      .delete(`/api/v1/representatives/${data.id}`)
      .set(auth());
    expect(gone.status).toBe(404);
    expect(gone.body.message).toBe(`🛑 No document for this ID: ${data.id}`);
  });
});
