import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { CustomerOrganization } from './customer-organization.entity.js';
import { Customer } from './customer.entity.js';

export interface CustomerOrganizationRef {
  id: string;
  name: string;
}

/**
 * Customers as the legacy model saw them: a soft-deleted customer is not found by any
 * lookup (the legacy `pre(/^find/)` hook).
 */
@Injectable()
export class CustomersRepository {
  constructor(
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
    @InjectRepository(CustomerOrganization)
    private readonly links: Repository<CustomerOrganization>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<Customer | null> {
    return this.customers.findOneBy({ id, isDeleted: false });
  }

  emailTaken(email: string, exceptId?: string): Promise<boolean> {
    return this.customers.existsBy({
      email,
      isDeleted: false,
      ...(exceptId ? { id: Not(exceptId) } : {}),
    });
  }

  phoneTaken(phone: string, exceptId?: string): Promise<boolean> {
    return this.customers.existsBy({
      phone,
      isDeleted: false,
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

  /** Inserts the customer and its organization links in one transaction. */
  create(
    customer: Partial<Customer>,
    organizationIds: string[],
  ): Promise<Customer> {
    return this.dataSource.transaction(async (manager) => {
      const created = await manager.save(manager.create(Customer, customer));
      await this.link(manager.getRepository(CustomerOrganization), created.id, [
        ...new Set(organizationIds),
      ]);
      return manager.findOneByOrFail(Customer, { id: created.id });
    });
  }

  /** Updates the columns and, when given, replaces the organization links. */
  async update(
    id: string,
    changes: Partial<Customer>,
    organizationIds?: string[],
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      if (Object.keys(changes).length > 0) {
        await manager.update(Customer, { id }, changes);
      }
      if (organizationIds) {
        const links = manager.getRepository(CustomerOrganization);
        await links.delete({ customerId: id });
        await this.link(links, id, [...new Set(organizationIds)]);
      }
    });
  }

  async softDelete(id: string): Promise<boolean> {
    const result = await this.customers.update(
      { id, isDeleted: false },
      { isDeleted: true, status: 'inactive' },
    );
    return (result.affected ?? 0) > 0;
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.customers.delete({ id, isDeleted: false });
    return (result.affected ?? 0) > 0;
  }

  /** False when the customer already had the organization. */
  async addOrganization(
    customerId: string,
    organizationId: string,
  ): Promise<boolean> {
    const result = await this.links
      .createQueryBuilder()
      .insert()
      .values({ customerId, organizationId })
      .orIgnore()
      .returning('customer_id')
      .execute();
    return (result.raw as unknown[]).length > 0;
  }

  /** False when the customer did not have the organization. */
  async removeOrganization(
    customerId: string,
    organizationId: string,
  ): Promise<boolean> {
    const result = await this.links.delete({ customerId, organizationId });
    return (result.affected ?? 0) > 0;
  }

  /** Each customer's organizations (id and trade name), oldest organization first. */
  async organizationsOf(
    customerIds: string[],
  ): Promise<Map<string, CustomerOrganizationRef[]>> {
    const byCustomer = new Map<string, CustomerOrganizationRef[]>(
      customerIds.map((id) => [id, []]),
    );
    if (customerIds.length === 0) return byCustomer;
    const rows = await this.links
      .createQueryBuilder('link')
      .innerJoin('link.organization', 'organization')
      .select('link.customerId', 'customerId')
      .addSelect('organization.id', 'id')
      .addSelect('organization.tradeName', 'name')
      .where({ customerId: In(customerIds) })
      .orderBy('organization.id', 'ASC')
      .getRawMany<{ customerId: string } & CustomerOrganizationRef>();
    for (const { customerId, id, name } of rows) {
      byCustomer.get(customerId)?.push({ id, name });
    }
    return byCustomer;
  }

  /** Legacy list: customers not soft-deleted; `organizationId` limits it to one organization. */
  page(query: RawQuery, organizationId?: string): Promise<Page<Customer>> {
    return findPage(this.customers, query, {
      hidden: ['isDeleted'],
      scope: (qb, alias) => {
        qb.andWhere(`${alias}.isDeleted = false`);
        if (organizationId) {
          qb.andWhere(
            `EXISTS (SELECT 1 FROM customer_organizations link WHERE link.customer_id = ${alias}.id AND link.organization_id = :organizationId)`,
            { organizationId },
          );
        }
      },
    });
  }

  private async link(
    links: Repository<CustomerOrganization>,
    customerId: string,
    organizationIds: string[],
  ): Promise<void> {
    if (organizationIds.length === 0) return;
    await links.insert(
      organizationIds.map((organizationId) => ({ customerId, organizationId })),
    );
  }
}
