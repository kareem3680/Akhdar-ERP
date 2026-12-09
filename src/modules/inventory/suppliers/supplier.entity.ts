import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { CURRENCIES, type Currency } from '../../../common/constants/enums.js';
import {
  BaseEntity,
  numericTransformer,
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { User } from '../../identity/users/user.entity.js';

export const PAYMENT_TERMS = [
  'net-30',
  'net-60',
  'net-90',
  'prepaid',
  'cod',
] as const;
export const SUPPLIER_STATUSES = ['active', 'inactive', 'suspended'] as const;

export class SupplierContactPerson {
  @Column({ type: 'varchar', nullable: true })
  name: string | null;

  @Column({ type: 'varchar', nullable: true })
  position: string | null;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', nullable: true })
  email: string | null;
}

@Entity('suppliers')
export class Supplier extends BaseEntity {
  @Index('idx_suppliers_name')
  @Column({ type: 'varchar' })
  name: string;

  // PostgreSQL unique indexes allow many NULLs, matching the legacy sparse unique index.
  @Index('uq_suppliers_email', { unique: true })
  @Column({ type: 'varchar', nullable: true })
  email: string | null;

  @Column({ type: 'varchar' })
  address: string;

  @Index('uq_suppliers_phone', { unique: true })
  @Column({ type: 'varchar' })
  phone: string;

  @Column({ type: 'varchar', nullable: true })
  taxId: string | null;

  @Column({ type: 'varchar', nullable: true })
  website: string | null;

  @Column(() => SupplierContactPerson)
  contactPerson: SupplierContactPerson;

  @Column({
    type: 'enum',
    enum: PAYMENT_TERMS,
    enumName: 'payment_terms',
    default: 'net-30',
  })
  paymentTerms: (typeof PAYMENT_TERMS)[number];

  @Column({
    type: 'enum',
    enum: CURRENCIES,
    enumName: 'currency',
    default: 'EGP',
  })
  currency: Currency;

  @Column({ type: 'numeric', default: 3, transformer: numericTransformer })
  rating: number;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({
    type: 'enum',
    enum: SUPPLIER_STATUSES,
    enumName: 'supplier_status',
    default: 'active',
  })
  status: (typeof SUPPLIER_STATUSES)[number];

  @Index('idx_suppliers_created_by_id')
  @Column(objectIdColumn)
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: Relation<User>;

  @Column({ type: 'boolean', default: false, select: false })
  isDeleted: boolean;
}
