import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { SupplierOrganization } from './supplier-organization.entity.js';
import { Supplier } from './supplier.entity.js';

export interface SupplierOrganizationRef {
  id: string;
  tradeName: string;
}

/**
 * Suppliers as the legacy model saw them: a soft-deleted supplier is not found by any
 * lookup (the legacy `pre(/^find/)` hook).
 */
@Injectable()
export class SuppliersRepository {
  constructor(
    @InjectRepository(Supplier)
    private readonly suppliers: Repository<Supplier>,
    @InjectRepository(SupplierOrganization)
    private readonly links: Repository<SupplierOrganization>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<Supplier | null> {
    return this.suppliers.findOneBy({ id, isDeleted: false });
  }

  findWithCreator(id: string): Promise<Supplier | null> {
    return this.suppliers.findOne({
      where: { id, isDeleted: false },
      relations: { createdBy: true },
    });
  }

  taken(
    field: 'email' | 'phone',
    value: string,
    exceptId?: string,
  ): Promise<boolean> {
    return this.suppliers.existsBy({
      [field]: value,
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

  /** Inserts the supplier and its organization links in one transaction. */
  create(
    supplier: Partial<Supplier>,
    organizationIds: string[],
  ): Promise<Supplier> {
    return this.dataSource.transaction(async (manager) => {
      const created = await manager.save(manager.create(Supplier, supplier));
      await this.link(
        manager.getRepository(SupplierOrganization),
        created.id,
        organizationIds,
      );
      return manager.findOneByOrFail(Supplier, { id: created.id });
    });
  }

  /** Updates the columns and, when given, replaces the organization links. */
  async update(
    id: string,
    changes: Partial<Supplier>,
    organizationIds?: string[],
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      if (Object.keys(changes).length > 0) {
        await manager.update(Supplier, { id }, changes);
      }
      if (organizationIds) {
        const links = manager.getRepository(SupplierOrganization);
        await links.delete({ supplierId: id });
        await this.link(links, id, organizationIds);
      }
    });
  }

  async softDelete(id: string): Promise<boolean> {
    const result = await this.suppliers.update(
      { id, isDeleted: false },
      { isDeleted: true },
    );
    return (result.affected ?? 0) > 0;
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.suppliers.delete({ id, isDeleted: false });
    return (result.affected ?? 0) > 0;
  }

  /** False when the supplier already had the organization. */
  async addOrganization(
    supplierId: string,
    organizationId: string,
  ): Promise<boolean> {
    const result = await this.links
      .createQueryBuilder()
      .insert()
      .values({ supplierId, organizationId })
      .orIgnore()
      .returning('supplier_id')
      .execute();
    return (result.raw as unknown[]).length > 0;
  }

  /** Each supplier's organizations, oldest organization first. */
  async organizationsOf(
    supplierIds: string[],
  ): Promise<Map<string, SupplierOrganizationRef[]>> {
    const bySupplier = new Map<string, SupplierOrganizationRef[]>(
      supplierIds.map((id) => [id, []]),
    );
    if (supplierIds.length === 0) return bySupplier;
    const rows = await this.links
      .createQueryBuilder('link')
      .innerJoin('link.organization', 'organization')
      .select('link.supplierId', 'supplierId')
      .addSelect('organization.id', 'id')
      .addSelect('organization.tradeName', 'tradeName')
      .where({ supplierId: In(supplierIds) })
      .orderBy('organization.id', 'ASC')
      .getRawMany<{ supplierId: string } & SupplierOrganizationRef>();
    for (const { supplierId, id, tradeName } of rows) {
      bySupplier.get(supplierId)?.push({ id, tradeName });
    }
    return bySupplier;
  }

  /** Legacy list: suppliers not soft-deleted; `organizationId` limits it to one organization. */
  page(query: RawQuery, organizationId?: string): Promise<Page<Supplier>> {
    return findPage(this.suppliers, query, {
      relations: ['createdBy'],
      hidden: ['isDeleted'],
      scope: (qb, alias) => {
        qb.andWhere(`${alias}.isDeleted = false`);
        if (organizationId) {
          qb.andWhere(
            `EXISTS (SELECT 1 FROM supplier_organizations link WHERE link.supplier_id = ${alias}.id AND link.organization_id = :organizationId)`,
            { organizationId },
          );
        }
      },
    });
  }

  private async link(
    links: Repository<SupplierOrganization>,
    supplierId: string,
    organizationIds: string[],
  ): Promise<void> {
    const unique = [...new Set(organizationIds)];
    if (unique.length === 0) return;
    await links.insert(
      unique.map((organizationId) => ({ supplierId, organizationId })),
    );
  }
}
