import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { UserOrganization } from '../../organization/organizations/user-organization.entity.js';
import { User } from './user.entity.js';

/** Columns no client may search, filter or sort on. */
const SECRET_COLUMNS = [
  'passwordHash',
  'passwordResetCode',
  'passwordResetCodeExpiresAt',
  'passwordResetCodeVerified',
  'passwordResetAttempts',
  'lastResetCodeSentAt',
  'resetCodeRequests',
  'refreshTokenHash',
  'refreshTokenExpires',
  'changedPasswordAt',
];

@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserOrganization)
    private readonly links: Repository<UserOrganization>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOneBy({ email: email.toLowerCase() });
  }

  /** A user holding this unexpired reset code (legacy lookup by code alone). */
  findByResetCode(hashedCode: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .where('user.passwordResetCode = :hashedCode', { hashedCode })
      .andWhere('user.passwordResetCodeExpiresAt > now()')
      .getOne();
  }

  async emailTaken(email: string, exceptId?: string): Promise<boolean> {
    return this.users.existsBy({
      email: email.toLowerCase(),
      ...(exceptId ? { id: Not(exceptId) } : {}),
    });
  }

  async missingOrganizations(ids: string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const found = await this.dataSource
      .getRepository(Organization)
      .find({ select: { id: true }, where: { id: In(ids) } });
    const existing = new Set(found.map((organization) => organization.id));
    return ids.filter((id) => !existing.has(id));
  }

  /** Inserts the user and its organization links in one transaction; returns the stored row. */
  async create(user: Partial<User>, organizationIds: string[]): Promise<User> {
    return this.dataSource.transaction(async (manager) => {
      const created = await manager.save(manager.create(User, user));
      if (organizationIds.length > 0) {
        await manager.insert(
          UserOrganization,
          [...new Set(organizationIds)].map((organizationId) => ({
            userId: created.id,
            organizationId,
          })),
        );
      }
      return manager.findOneByOrFail(User, { id: created.id });
    });
  }

  async update(id: string, changes: Partial<User>): Promise<void> {
    await this.users.update({ id }, changes);
  }

  /** Organization ids per user, oldest organization first. */
  async organizationIds(userIds: string[]): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>(userIds.map((id) => [id, []]));
    if (userIds.length === 0) return result;
    const links = await this.links.find({
      where: { userId: In(userIds) },
      order: { organizationId: 'ASC' },
    });
    for (const link of links)
      result.get(link.userId)?.push(link.organizationId);
    return result;
  }

  page(query: RawQuery): Promise<Page<User>> {
    return findPage(this.users, query, {
      searchable: ['name', 'email', 'phone', 'position'],
      hidden: SECRET_COLUMNS,
    });
  }
}
