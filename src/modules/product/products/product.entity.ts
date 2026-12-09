import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import {
  BaseEntity,
  numericTransformer,
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { Category } from '../categories/category.entity.js';

@Entity('products')
export class Product extends BaseEntity {
  @Column({ type: 'varchar' })
  name: string;

  @Index('uq_products_code', { unique: true })
  @Column({ type: 'varchar' })
  code: string;

  @Column({ type: 'numeric', transformer: numericTransformer })
  wholesalePrice: number;

  @Column({ type: 'numeric', transformer: numericTransformer })
  retailPrice: number;

  @Column({ type: 'numeric', transformer: numericTransformer })
  tax: number;

  @Column({ type: 'varchar', nullable: true })
  description: string | null;

  @Index('idx_products_category_id')
  @Column(objectIdColumn)
  categoryId: string;

  @ManyToOne(() => Category, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category?: Relation<Category>;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  unit: number;

  @Column({ type: 'varchar', array: true, default: () => "'{}'" })
  img: string[];

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  total: number;
}
