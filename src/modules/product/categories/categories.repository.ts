import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { Category } from './category.entity.js';

@Injectable()
export class CategoriesRepository {
  constructor(
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
  ) {}

  findById(id: string): Promise<Category | null> {
    return this.categories.findOneBy({ id });
  }

  /** Exact, case-sensitive match, as the legacy lookup and unique index. */
  nameTaken(category: string, exceptId?: string): Promise<boolean> {
    return this.categories.existsBy({
      category,
      ...(exceptId ? { id: Not(exceptId) } : {}),
    });
  }

  create(category: string): Promise<Category> {
    return this.categories.save(this.categories.create({ category }));
  }

  async update(id: string, changes: Partial<Category>): Promise<void> {
    await this.categories.update({ id }, changes);
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.categories.delete({ id });
    return (result.affected ?? 0) > 0;
  }

  page(query: RawQuery): Promise<Page<Category>> {
    return findPage(this.categories, query);
  }
}
