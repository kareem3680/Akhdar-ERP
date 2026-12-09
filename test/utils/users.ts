import { randomBytes } from 'node:crypto';
import { PasswordHasher } from '@nestjs/authentication';
import { AuthTokensService } from '../../src/modules/identity/auth/auth-tokens.service.js';
import { User } from '../../src/modules/identity/users/user.entity.js';
import type { TestApp } from './test-app.js';

export const TEST_PASSWORD = 'secret123';

export const uniqueEmail = () =>
  `user-${randomBytes(5).toString('hex')}@example.com`;

/** Inserts a user directly and signs an access token for it, without the sign-in route. */
export async function createUser(
  testApp: TestApp,
  overrides: Partial<User> = {},
): Promise<{ user: User; token: string }> {
  const users = testApp.dataSource.getRepository(User);
  const user = await users.save(
    users.create({
      name: 'Test User',
      email: uniqueEmail(),
      passwordHash: await testApp.app.get(PasswordHasher).hash(TEST_PASSWORD),
      ...overrides,
    }),
  );
  const token = await testApp.app
    .get(AuthTokensService)
    .signAccessToken(user.id);
  return { user, token };
}
