import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import type { UserRole } from '../../identity/users/user.entity.js';

/** Legacy role ranks, used to compare an employee's role with the signed-in user's. */
const LEVEL: Record<string, number> = {
  admin: 7,
  CEO: 6,
  HR: 5,
  manager: 4,
  accountant: 3,
  supervisor: 2,
  employee: 1,
};

/**
 * Roles each user may give an employee. Legacy lists also named `supervisor`, which the
 * employee schema refused, and dropped `HR` (an array hole), so neither can be assigned.
 */
const ASSIGNABLE: Partial<Record<UserRole, readonly string[]>> = {
  admin: ['admin', 'employee', 'manager', 'CEO', 'accountant'],
  CEO: ['employee', 'manager', 'accountant'],
};
const STORABLE = new Set(['admin', 'employee', 'manager', 'CEO', 'accountant']);

const level = (role: string): number => LEVEL[role] ?? 0;

/** Create and update: the role must exist and be one the user may assign. */
export function assertAssignable(
  role: string,
  actor: UserRole,
  options: { notAboveActor?: boolean } = {},
): void {
  if (!STORABLE.has(role)) {
    throw new ApiError('🛑 Invalid role', HttpStatus.BAD_REQUEST);
  }
  if (!(ASSIGNABLE[actor] ?? ['employee']).includes(role)) {
    throw new ApiError(
      '🛑 You are not authorized to assign this role',
      HttpStatus.FORBIDDEN,
    );
  }
  if (options.notAboveActor && level(role) > level(actor)) {
    throw new ApiError(
      '🛑 You cannot assign a role higher than your own',
      HttpStatus.FORBIDDEN,
    );
  }
}

/** Delete and activate: only admins act on admin, CEO and HR employees, nobody above themselves. */
export function assertCanManage(
  employeeRole: string,
  actor: UserRole,
  verb: 'delete' | 'activate',
): void {
  if (level(employeeRole) >= LEVEL.HR! && actor !== 'admin') {
    throw new ApiError(
      `🛑 You are not authorized to ${verb} this employee`,
      HttpStatus.FORBIDDEN,
    );
  }
  if (level(employeeRole) > level(actor)) {
    throw new ApiError(
      `🛑 You cannot ${verb} an employee with a higher role level`,
      HttpStatus.FORBIDDEN,
    );
  }
}

/** Legacy bonus when none is given: a share of the salary by experience level. */
export function bonusFor(levelOfExperience: string, salary: number): number {
  const share: Record<string, number> = {
    junior: 0.05,
    mid: 0.1,
    senior: 0.15,
    expert: 0.2,
  };
  return salary * (share[levelOfExperience] ?? 0);
}
