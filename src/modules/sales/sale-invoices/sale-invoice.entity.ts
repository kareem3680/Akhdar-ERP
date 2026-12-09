import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import {
  INVOICE_PAYMENT_STATUSES,
  type InvoicePaymentStatus,
} from '../../../common/constants/enums.js';
import {
  BaseEntity,
  numericTransformer,
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { Customer } from '../../customer/customers/customer.entity.js';
import { User } from '../../identity/users/user.entity.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { SaleOrder } from '../sale-orders/sale-order.entity.js';
import { SaleInvoiceItem } from './sale-invoice-item.entity.js';

@Entity('sale_invoices')
export class SaleInvoice extends BaseEntity {
  @Index('uq_sale_invoices_invoice_number', { unique: true })
  @Column({ type: 'varchar' })
  invoiceNumber: string;

  @Index('idx_sale_invoices_sale_order_id')
  @Column(objectIdColumn)
  saleOrderId: string;

  @ManyToOne(() => SaleOrder, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'sale_order_id' })
  saleOrder?: Relation<SaleOrder>;

  @Index('idx_sale_invoices_customer_id')
  @Column(objectIdColumn)
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer?: Relation<Customer>;

  @Index('idx_sale_invoices_organization_id')
  @Column(objectIdColumn)
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Relation<Organization>;

  @OneToMany(() => SaleInvoiceItem, (item) => item.saleInvoice, {
    cascade: true,
  })
  products?: Relation<SaleInvoiceItem[]>;

  @Column({
    type: 'enum',
    enum: INVOICE_PAYMENT_STATUSES,
    enumName: 'invoice_payment_status',
    default: 'unpaid',
  })
  paymentStatus: InvoicePaymentStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'numeric', transformer: numericTransformer })
  totalPayment: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  amountPaid: number;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  amountDue: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  dueDate: Date | null;

  @Index('idx_sale_invoices_created_by_id')
  @Column(objectIdColumn)
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: Relation<User>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
