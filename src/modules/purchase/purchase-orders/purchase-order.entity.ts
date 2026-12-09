import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import { CURRENCIES, type Currency } from '../../../common/constants/enums.js';
import {
  BaseEntity,
  numericTransformer,
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { User } from '../../identity/users/user.entity.js';
import { Supplier } from '../../inventory/suppliers/supplier.entity.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { PurchaseOrderItem } from './purchase-order-item.entity.js';

export const PURCHASE_ORDER_STATUSES = [
  'draft',
  'approved',
  'shipped',
  'delivered',
  'canceled',
  'invoiced',
] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

@Entity('purchase_orders')
export class PurchaseOrder extends BaseEntity {
  @Index('idx_purchase_orders_supplier_id')
  @Column(objectIdColumn)
  supplierId: string;

  @ManyToOne(() => Supplier, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'supplier_id' })
  supplier?: Relation<Supplier>;

  @Index('idx_purchase_orders_organization_id')
  @Column(objectIdColumn)
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Relation<Organization>;

  @Index('uq_purchase_orders_invoice_number', { unique: true })
  @Column({ type: 'varchar', nullable: true })
  invoiceNumber: string | null;

  @OneToMany(() => PurchaseOrderItem, (item) => item.purchaseOrder, {
    cascade: true,
  })
  products?: Relation<PurchaseOrderItem[]>;

  @Column({ type: 'timestamptz' })
  expectedDeliveryDate: Date;

  @Column({ type: 'enum', enum: CURRENCIES, enumName: 'currency' })
  currency: Currency;

  @Index('idx_purchase_orders_status')
  @Column({
    type: 'enum',
    enum: PURCHASE_ORDER_STATUSES,
    enumName: 'purchase_order_status',
    default: 'draft',
  })
  status: PurchaseOrderStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Index('idx_purchase_orders_created_by_id')
  @Column(objectIdColumn)
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: Relation<User>;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  totalAmount: number | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
