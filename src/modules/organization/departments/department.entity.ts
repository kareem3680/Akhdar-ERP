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
import { Employee } from '../employees/employee.entity.js';

@Entity('departments')
export class Department extends BaseEntity {
  @Index('uq_departments_name', { unique: true })
  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar', nullable: true })
  code: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @Index('idx_departments_manager_id')
  @Column({ ...objectIdColumn, nullable: true })
  managerId: string | null;

  @ManyToOne(() => Employee, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'manager_id' })
  manager?: Relation<Employee | null>;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  budget: number | null;

  @Column({ type: 'varchar', nullable: true })
  location: string | null;

  @Column({ type: 'varchar', default: '#3498db' })
  color: string;

  @Column({ ...objectIdColumn, nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: Relation<User | null>;
}
