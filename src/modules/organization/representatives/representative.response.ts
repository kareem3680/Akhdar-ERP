import { compact } from '../../../common/utils/compact.js';
import type { User } from '../../identity/users/user.entity.js';
import type { Representative } from './representative.entity.js';

type UserField =
  'name' | 'email' | 'phone' | 'role' | 'position' | 'jobId' | 'hireDate';

/** A populated user reference with the legacy `select` list. */
const person = (user: User, fields: readonly UserField[]) =>
  compact({
    _id: user.id,
    ...Object.fromEntries(fields.map((field) => [field, user[field]])),
  });

/** Populated fields per legacy route: the list selects fewer than a single read. */
export const LIST_PEOPLE = {
  user: ['name', 'email', 'phone', 'role', 'position'],
  supervisor: ['name', 'email', 'phone'],
} as const;
export const DETAIL_PEOPLE = {
  user: ['name', 'email', 'phone', 'role', 'position', 'jobId', 'hireDate'],
  supervisor: ['name', 'email', 'phone', 'position'],
} as const;

/**
 * The legacy `sanitizeRepresentative` shape. With `people`, loaded users are shown as the
 * legacy populated objects; otherwise as ids (create and update).
 */
export function toRepresentativeResponse(
  representative: Representative,
  people?: typeof LIST_PEOPLE | typeof DETAIL_PEOPLE,
) {
  const { user, supervisor } = representative;
  return compact({
    id: representative.id,
    user: people && user ? person(user, people.user) : representative.userId,
    region: representative.region,
    territory: representative.territory,
    supervisor:
      people && supervisor
        ? person(supervisor, people.supervisor)
        : representative.supervisorId,
    commissionRate: representative.commissionRate,
    targetSales: representative.targetSales,
    currentSales: representative.currentSales,
    active: representative.active,
    createdAt: representative.createdAt,
    updatedAt: representative.updatedAt,
  });
}
