import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { Category } from '../categories/category.entity.js';
import { Product } from './product.entity.js';

@Injectable()
export class ProductsRepository {
  constructor(
    @InjectRepository(Product)
    private readonly products: Repository<Product>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<Product | null> {
    return this.products.findOneBy({ id });
  }

  findWithCategory(id: string): Promise<Product | null> {
    return this.products.findOne({
      where: { id },
      relations: { category: true },
    });
  }

  codeTaken(code: string, exceptId?: string): Promise<boolean> {
    return this.products.existsBy({
      code,
      ...(exceptId ? { id: Not(exceptId) } : {}),
    });
  }

  categoryExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(Category).existsBy({ id });
  }

  create(product: Partial<Product>): Promise<Product> {
    return this.products.save(this.products.create(product));
  }

  /**
   * Updates the columns and `total` (unit × wholesale price, the legacy pre-save hook) in
   * one statement. SET expressions read the old row, so total uses the new values given.
   */
  async update(id: string, changes: Partial<Product>): Promise<void> {
    await this.products
      .createQueryBuilder()
      .update()
      .set({
        ...changes,
        total: () =>
          'COALESCE(CAST(:totalUnit AS numeric), unit) * COALESCE(CAST(:totalPrice AS numeric), wholesale_price)',
      })
      .where('id = :id', { id })
      .setParameters({
        totalUnit: changes.unit ?? null,
        totalPrice: changes.wholesalePrice ?? null,
      })
      .execute();
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.products.delete({ id });
    return (result.affected ?? 0) > 0;
  }

  byCategory(categoryId: string): Promise<Product[]> {
    return this.products.find({
      where: { categoryId },
      relations: { category: true },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  page(query: RawQuery): Promise<Page<Product>> {
    return findPage(this.products, query, { relations: ['category'] });
  }
}
