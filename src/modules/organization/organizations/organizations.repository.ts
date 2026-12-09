import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { CustomerOrganization } from '../../customer/customers/customer-organization.entity.js';
import { Customer } from '../../customer/customers/customer.entity.js';
import { User } from '../../identity/users/user.entity.js';
import { Organization } from './organization.entity.js';
import { UserOrganization } from './user-organization.entity.js';

@Injectable()
export class OrganizationsRepository {
  constructor(
    @InjectRepository(Organization)
    private readonly organizations: Repository<Organization>,
    @InjectRepository(UserOrganization)
    private readonly members: Repository<UserOrganization>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<Organization | null> {
    return this.organizations.findOneBy({ id });
  }

  findWithOwner(id: string): Promise<Organization | null> {
    return this.organizations.findOne({
      where: { id },
      relations: { user: true },
    });
  }

  emailTaken(email: string, exceptId?: string): Promise<boolean> {
    return this.organizations.existsBy({
      email,
      ...(exceptId ? { id: Not(exceptId) } : {}),
    });
  }

  userExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(User).existsBy({ id });
  }

  /** Inserts the organization and adds it to its owner's organizations (legacy pre-save hook). */
  create(organization: Partial<Organization>): Promise<Organization> {
    return this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(Organization, organization),
      );
      await manager
        .createQueryBuilder()
        .insert()
        .into(UserOrganization)
        .values({ userId: created.userId, organizationId: created.id })
        .orIgnore()
        .execute();
      return manager.findOneByOrFail(Organization, { id: created.id });
    });
  }

  async update(id: string, changes: Partial<Organization>): Promise<void> {
    await this.organizations.update({ id }, changes);
  }

  /**
   * Soft-deletes the organization's customers, then deletes it, in one transaction. A row
   * that still references the organization (orders, invoices, ...) makes the delete fail.
   */
  async delete(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const linked = manager
        .createQueryBuilder(CustomerOrganization, 'link')
        .select('link.customerId')
        .where('link.organizationId = :id', { id });
      await manager
        .createQueryBuilder()
        .update(Customer)
        .set({ isDeleted: true, status: 'inactive' })
        .where(`id IN (${linked.getQuery()})`)
        .setParameters(linked.getParameters())
        .execute();
      await manager.delete(Organization, { id });
    });
  }

  /** Customers of the organization that are not soft-deleted, oldest first. */
  activeCustomers(organizationId: string): Promise<Customer[]> {
    return this.dataSource
      .getRepository(Customer)
      .createQueryBuilder('customer')
      .innerJoin(
        CustomerOrganization,
        'link',
        'link.customerId = customer.id AND link.organizationId = :organizationId',
        { organizationId },
      )
      .where('customer.isDeleted = false')
      .orderBy('customer.id', 'ASC')
      .getMany();
  }

  /** Number of users linked to each organization. */
  async memberCounts(organizationIds: string[]): Promise<Map<string, number>> {
    const counts = new Map<string, number>(
      organizationIds.map((id) => [id, 0]),
    );
    if (organizationIds.length === 0) return counts;
    const rows = await this.members
      .createQueryBuilder('member')
      .select('member.organizationId', 'organizationId')
      .addSelect('COUNT(*)::int', 'count')
      .where({ organizationId: In(organizationIds) })
      .groupBy('member.organizationId')
      .getRawMany<{ organizationId: string; count: number }>();
    for (const row of rows) counts.set(row.organizationId, row.count);
    return counts;
  }

  /** Legacy list; `ownerId` limits it to the organizations that user owns. */
  page(query: RawQuery, ownerId?: string): Promise<Page<Organization>> {
    return findPage(this.organizations, query, {
      relations: ['user'],
      scope: ownerId
        ? (qb, alias) => qb.andWhere(`${alias}.userId = :ownerId`, { ownerId })
        : undefined,
    });
  }
}
