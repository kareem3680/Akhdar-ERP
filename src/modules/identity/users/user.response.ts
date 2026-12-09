import { compact } from '../../../common/utils/compact.js';
import type { User } from './user.entity.js';

/** The legacy `sanitizeUser` shape. */
export function toUserResponse(user: User, organizationIds: string[]) {
  return compact({
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    active: user.active,
    role: user.role,
    position: user.position,
    jobId: user.jobId,
    hireDate: user.hireDate,
    organizations: organizationIds.map((organization_id) => ({
      organization_id,
    })),
  });
}

export type UserResponse = ReturnType<typeof toUserResponse>;
