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
import { Customer } from '../../customer/customers/customer.entity.js';
import { User } from '../../identity/users/user.entity.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { SaleOrderItem } from './sale-order-item.entity.js';

// 'pending' is outside the legacy schema enum but is written when a sale invoice is deleted.
export const SALE_ORDER_STATUSES = [
  'draft',
  'approved',
  'shipped',
  'delivered',
  'canceled',
  'invoiced',
  'pending',
] as const;
export type SaleOrderStatus = (typeof SALE_ORDER_STATUSES)[number];

export const SALE_ORDER_PAYMENT_STATUSES = [
  'pending',
  'partial',
  'paid',
] as const;
export type SaleOrderPaymentStatus =
  (typeof SALE_ORDER_PAYMENT_STATUSES)[number];

@Entity('sale_orders')
export class SaleOrder extends BaseEntity {
  @Index('idx_sale_orders_customer_id')
  @Column(objectIdColumn)
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer?: Relation<Customer>;

  @Index('idx_sale_orders_organization_id')
  @Column(objectIdColumn)
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Relation<Organization>;

  @Index('uq_sale_orders_invoice_number', { unique: true })
  @Column({ type: 'varchar', nullable: true })
  invoiceNumber: string | null;

  @OneToMany(() => SaleOrderItem, (item) => item.saleOrder, { cascade: true })
  products?: Relation<SaleOrderItem[]>;

  @Column({ type: 'timestamptz' })
  expectedDeliveryDate: Date;

  @Column({ type: 'enum', enum: CURRENCIES, enumName: 'currency' })
  currency: Currency;

  @Index('idx_sale_orders_status')
  @Column({
    type: 'enum',
    enum: SALE_ORDER_STATUSES,
    enumName: 'sale_order_status',
    default: 'draft',
  })
  status: SaleOrderStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Index('idx_sale_orders_created_by_id')
  @Column(objectIdColumn)
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: Relation<User>;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  shippingCost: number;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  totalAmount: number | null;

  @Column({
    type: 'enum',
    enum: SALE_ORDER_PAYMENT_STATUSES,
    enumName: 'sale_order_payment_status',
    default: 'pending',
  })
  paymentStatus: SaleOrderPaymentStatus;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
