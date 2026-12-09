import { Column, Entity } from 'typeorm';
import {
  BaseEntity,
  numericTransformer,
} from '../../../shared/database/base.entity.js';

@Entity('mobile_stocks')
export class MobileStock extends BaseEntity {
  /** Free text in the legacy model, not a reference. */
  @Column({ type: 'varchar' })
  representative: string;

  @Column({ type: 'numeric', transformer: numericTransformer })
  capacity: number;

  @Column({ type: 'integer' })
  year: number;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar' })
  brand: string;
}
