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
import { User } from '../../identity/users/user.entity.js';

@Entity('representatives')
export class Representative extends BaseEntity {
  @Index('idx_representatives_user_id')
  @Column(objectIdColumn)
  userId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;

  @Column({ type: 'varchar' })
  region: string;

  @Column({ type: 'varchar' })
  territory: string;

  @Column({ ...objectIdColumn, nullable: true })
  supervisorId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'supervisor_id' })
  supervisor?: Relation<User | null>;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  commissionRate: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  targetSales: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  currentSales: number;

  @Column({ type: 'boolean', default: true })
  active: boolean;
}
