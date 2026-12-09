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
import { Organization } from '../../organization/organizations/organization.entity.js';

export const INVENTORY_STATUSES = [
  'active',
  'inactive',
  'maintenance',
] as const;
export type InventoryStatus = (typeof INVENTORY_STATUSES)[number];

@Entity('inventories')
export class Inventory extends BaseEntity {
  @Index('idx_inventories_name')
  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar', default: '' })
  avatar: string;

  @Column({ type: 'varchar' })
  location: string;

  @Column({ type: 'numeric', default: 1000, transformer: numericTransformer })
  capacity: number;

  @Index('idx_inventories_organization_id')
  @Column({ ...objectIdColumn, nullable: true })
  organizationId: string | null;

  @ManyToOne(() => Organization, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Relation<Organization | null>;

  @Column({ type: 'varchar', default: '' })
  description: string;

  @Index('idx_inventories_status')
  @Column({
    type: 'enum',
    enum: INVENTORY_STATUSES,
    enumName: 'inventory_status',
    default: 'active',
  })
  status: InventoryStatus;

  @Index('idx_inventories_manager_id')
  @Column({ ...objectIdColumn, nullable: true })
  managerId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'manager_id' })
  manager?: Relation<User | null>;

  @Column({ type: 'varchar', nullable: true })
  contactPhone: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
