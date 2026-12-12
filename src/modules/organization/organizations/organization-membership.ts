import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { User } from '../../identity/users/user.entity.js';
import { UserOrganization } from './user-organization.entity.js';

/**
 * The legacy organization check of the order and invoice services: admins act on every
 * organization, everyone else only on the organizations listed on their account.
 */
@Injectable()
export class OrganizationMembership {
  constructor(
    @InjectRepository(UserOrganization)
    private readonly members: Repository<UserOrganization>,
  ) {}

  /** The organizations the user may act on, or `null` for all of them (admins). */
  async scopeOf(user: User): Promise<string[] | null> {
    if (user.role === 'admin') return null;
    const links = await this.members.findBy({ userId: user.id });
    return links.map(({ organizationId }) => organizationId);
  }

  async canAct(user: User, organizationId: string): Promise<boolean> {
    const scope = await this.scopeOf(user);
    return scope === null || scope.includes(organizationId);
  }
}
