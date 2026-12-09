import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../shared/database/base.entity.js';

@Entity('categories')
export class Category extends BaseEntity {
  @Index('uq_categories_category', { unique: true })
  @Column({ type: 'varchar' })
  category: string;
}
