import { readFileSync } from 'node:fs';
import request from 'supertest';
import {
  USER_ROLES,
  type UserRole,
} from '../../src/modules/identity/users/user.entity.js';
import { newObjectId } from '../../src/shared/database/object-id.js';
import { createTestApp, type TestApp } from '../utils/test-app.js';
import { createUser } from '../utils/users.js';

interface LegacyRoute {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  auth: 'required' | 'public';
  roles: UserRole[] | null;
  legacyModule: string;
  registered?: boolean;
}

const readJson = <T>(name: string): T =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8')) as T;
const legacyRoutes = readJson<LegacyRoute[]>('./legacy-routes.json');
// Whole legacy modules, or features (a route prefix within a legacy module) while a
// module is moved feature by feature.
const { modules, features = [] } = readJson<{
  modules: string[];
  features?: { module: string; path: string }[];
}>('./cutover.json');
const routes = legacyRoutes.filter(
  (route) =>
    route.registered !== false &&
    (modules.includes(route.legacyModule) ||
      features.some(
        (feature) =>
          feature.module === route.legacyModule &&
          (route.path === feature.path ||
            route.path.startsWith(`${feature.path}/`)),
      )),
);

const NOT_LOGGED_IN = '🚫 You are not logged in. Please login and try again.';
const NOT_AUTHORIZED = '🚫 You are not authorized to access this route';

/**
 * The legacy route contract for every module served by NestJS (test/contract/cutover.json):
 * each route exists, refuses guests when legacy did, and applies the legacy role list.
 */
describe('Legacy route contract (e2e)', () => {
  let testApp: TestApp;
  const tokens = new Map<UserRole, string>();

  beforeAll(async () => {
    testApp = await createTestApp();
    for (const role of USER_ROLES) {
      tokens.set(role, (await createUser(testApp, { role })).token);
    }
  });

  afterAll(async () => {
    await testApp.close();
  });

  const call = (route: LegacyRoute, token?: string) => {
    const path = route.path.replace(/:[^/]+/g, () => newObjectId());
    const agent = request(testApp.app.getHttpServer());
    const pending =
      route.method === 'GET'
        ? agent.get(path)
        : route.method === 'POST'
          ? agent.post(path)
          : route.method === 'PUT'
            ? agent.put(path)
            : route.method === 'PATCH'
              ? agent.patch(path)
              : agent.delete(path);
    return (
      token ? pending.set('Authorization', `Bearer ${token}`) : pending
    ).send({});
  };

  it('covers at least one route', () => {
    expect(routes.length).toBeGreaterThan(0);
  });

  it.each(
    routes.map((route) => [`${route.method} ${route.path}`, route] as const),
  )('%s', async (_name, route) => {
    if (route.auth === 'required') {
      const guest = await call(route);
      expect(guest.status).toBe(401);
      expect(guest.body).toEqual({ status: 'fail', message: NOT_LOGGED_IN });
    }

    const denied = route.roles
      ? USER_ROLES.find((role) => !route.roles?.includes(role))
      : undefined;
    if (denied) {
      const response = await call(route, tokens.get(denied));
      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        status: 'fail',
        message: NOT_AUTHORIZED,
      });
    }

    const allowed = route.roles?.[0] ?? 'employee';
    const response = await call(
      route,
      route.auth === 'required' ? tokens.get(allowed) : undefined,
    );
    // The guards let it through: a 401 here is the handler's own (e.g. a missing refresh token).
    expect([NOT_LOGGED_IN, NOT_AUTHORIZED]).not.toContain(
      response.body.message,
    );
    expect(response.body.message ?? '').not.toMatch(
      /^🛑 Can not find this route/,
    );
  });
});
