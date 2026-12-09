import { Can } from '@nestjs/authorization';
import { Policy } from '@nestjs/authorization';
import type { User, UserRole } from '../users/user.entity.js';

/** The legacy `allowedTo(...roles)` check. */
@Policy()
export class RolesPolicy {
  hasAnyRole(user: User | null, roles: readonly UserRole[]): boolean {
    return user !== null && roles.includes(user.role);
  }
}

/** Route restricted to signed-in users with one of these roles (403 otherwise). */
export const Roles = (...roles: UserRole[]) =>
  Can(RolesPolicy, 'hasAnyRole', () => [roles]);
