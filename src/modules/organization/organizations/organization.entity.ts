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
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { User } from '../../identity/users/user.entity.js';

export const ORGANIZATION_STATUSES = [
  'active',
  'inactive',
  'suspended',
] as const;
export type OrganizationStatus = (typeof ORGANIZATION_STATUSES)[number];

@Entity('organizations')
export class Organization extends BaseEntity {
  @Column({ type: 'varchar' })
  tradeName: string;

  @Column({ type: 'varchar' })
  address: string;

  @Column({ type: 'varchar', array: true, default: () => "'{}'" })
  locations: string[];

  @Column({ type: 'varchar' })
  country: string;

  @Index('uq_organizations_email', { unique: true })
  @Column({ type: 'varchar' })
  email: string;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', nullable: true })
  website: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: ORGANIZATION_STATUSES,
    enumName: 'organization_status',
    default: 'active',
  })
  status: OrganizationStatus;

  @Index('idx_organizations_user_id')
  @Column(objectIdColumn)
  userId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;

  @Column({ type: 'varchar', default: '' })
  logo: string;

  @Column({ type: 'varchar', nullable: true })
  taxId: string | null;

  @Column({ type: 'varchar', nullable: true })
  industry: string | null;
}
