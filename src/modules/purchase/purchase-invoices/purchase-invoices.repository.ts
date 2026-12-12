import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type FindOptionsRelations, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { PurchaseInvoice } from './purchase-invoice.entity.js';

@Injectable()
export class PurchaseInvoicesRepository {
  constructor(
    @InjectRepository(PurchaseInvoice)
    private readonly invoices: Repository<PurchaseInvoice>,
  ) {}

  findById(
    id: string,
    relations: FindOptionsRelations<PurchaseInvoice> = {},
  ): Promise<PurchaseInvoice | null> {
    return this.invoices.findOne({
      where: { id },
      relations: { products: true, ...relations },
    });
  }

  existsForOrder(purchaseOrderId: string): Promise<boolean> {
    return this.invoices.existsBy({ purchaseOrderId });
  }

  create(values: Partial<PurchaseInvoice>): Promise<PurchaseInvoice> {
    return this.invoices.save(this.invoices.create(values));
  }

  async update(id: string, changes: Partial<PurchaseInvoice>): Promise<void> {
    if (Object.keys(changes).length > 0) {
      await this.invoices.update({ id }, changes);
    }
  }

  async delete(id: string): Promise<void> {
    await this.invoices.delete({ id });
  }

  page(
    query: RawQuery,
    organizationIds: string[] | null,
  ): Promise<Page<PurchaseInvoice>> {
    return findPage(this.invoices, query, {
      relations: ['products'],
      scope: (qb, alias) => {
        if (organizationIds) {
          qb.andWhere(`${alias}.organizationId IN (:...organizationIds)`, {
            organizationIds: organizationIds.length ? organizationIds : [''],
          });
        }
      },
    });
  }
}
