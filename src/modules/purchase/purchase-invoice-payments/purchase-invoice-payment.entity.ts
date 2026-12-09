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
import { Supplier } from '../../inventory/suppliers/supplier.entity.js';
import { PurchaseInvoice } from '../purchase-invoices/purchase-invoice.entity.js';

export const PURCHASE_PAYMENT_METHODS = ['cash', 'bank', 'credit'] as const;
export type PurchasePaymentMethod = (typeof PURCHASE_PAYMENT_METHODS)[number];

/** Legacy model `InvoicePayment` (collection `invoicepayments`). */
@Entity('purchase_invoice_payments')
export class PurchaseInvoicePayment extends BaseEntity {
  @Index('idx_purchase_invoice_payments_supplier_id')
  @Column(objectIdColumn)
  supplierId: string;

  @ManyToOne(() => Supplier, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'supplier_id' })
  supplier?: Relation<Supplier>;

  @Index('idx_purchase_invoice_payments_invoice_id')
  @Column(objectIdColumn)
  invoiceId: string;

  @ManyToOne(() => PurchaseInvoice, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'invoice_id' })
  invoice?: Relation<PurchaseInvoice>;

  @Column({ type: 'numeric', transformer: numericTransformer })
  amount: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  remainingAmount: number;

  @Column({
    type: 'enum',
    enum: PURCHASE_PAYMENT_METHODS,
    enumName: 'purchase_payment_method',
    default: 'cash',
  })
  paymentMethod: PurchasePaymentMethod;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  paymentDate: Date;

  @Column({ type: 'text', nullable: true })
  notes: string | null;
}
