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
import { Supplier } from '../../inventory/suppliers/supplier.entity.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { PurchaseOrder } from '../purchase-orders/purchase-order.entity.js';
import { PurchaseInvoiceItem } from './purchase-invoice-item.entity.js';

export const PURCHASE_INVOICE_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'completed',
] as const;
export type PurchaseInvoiceStatus = (typeof PURCHASE_INVOICE_STATUSES)[number];

@Entity('purchase_invoices')
export class PurchaseInvoice extends BaseEntity {
  @Index('uq_purchase_invoices_invoice_number', { unique: true })
  @Column({ type: 'varchar' })
  invoiceNumber: string;

  @Index('idx_purchase_invoices_purchase_order_id')
  @Column(objectIdColumn)
  purchaseOrderId: string;

  @ManyToOne(() => PurchaseOrder, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'purchase_order_id' })
  purchaseOrder?: Relation<PurchaseOrder>;

  @Index('idx_purchase_invoices_supplier_id')
  @Column(objectIdColumn)
  supplierId: string;

  @ManyToOne(() => Supplier, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'supplier_id' })
  supplier?: Relation<Supplier>;

  @Index('idx_purchase_invoices_organization_id')
  @Column(objectIdColumn)
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Relation<Organization>;

  @OneToMany(() => PurchaseInvoiceItem, (item) => item.purchaseInvoice, {
    cascade: true,
  })
  products?: Relation<PurchaseInvoiceItem[]>;

  @Column({
    type: 'enum',
    enum: INVOICE_PAYMENT_STATUSES,
    enumName: 'invoice_payment_status',
    default: 'unpaid',
  })
  paymentStatus: InvoicePaymentStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  totalPayment: number;

  @Column({ type: 'timestamptz' })
  dueDate: Date;

  @Column({
    type: 'enum',
    enum: PURCHASE_INVOICE_STATUSES,
    enumName: 'purchase_invoice_status',
    default: 'pending',
  })
  status: PurchaseInvoiceStatus;
}
