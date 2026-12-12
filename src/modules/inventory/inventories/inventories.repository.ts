import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { User } from '../../identity/users/user.entity.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { Inventory } from './inventory.entity.js';

@Injectable()
export class InventoriesRepository {
  constructor(
    @InjectRepository(Inventory)
    private readonly inventories: Repository<Inventory>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<Inventory | null> {
    return this.inventories.findOneBy({ id });
  }

  findWithReferences(id: string): Promise<Inventory | null> {
    return this.inventories.findOne({
      where: { id },
      relations: { organization: true, manager: true },
    });
  }

  organizationExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(Organization).existsBy({ id });
  }

  userExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(User).existsBy({ id });
  }

  create(inventory: Partial<Inventory>): Promise<Inventory> {
    return this.inventories.save(this.inventories.create(inventory));
  }

  async update(id: string, changes: Partial<Inventory>): Promise<void> {
    if (Object.keys(changes).length > 0) {
      await this.inventories.update({ id }, changes);
    }
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.inventories.delete({ id });
    return (result.affected ?? 0) > 0;
  }

  page(query: RawQuery): Promise<Page<Inventory>> {
    return findPage(this.inventories, query);
  }
}
