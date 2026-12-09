import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import {
  IdOnlyEntity,
  numericTransformer,
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { Inventory } from '../../inventory/inventories/inventory.entity.js';
import { Product } from '../../product/products/product.entity.js';
import { PurchaseInvoice } from './purchase-invoice.entity.js';

/** Legacy embedded `PurchaseInvoice.products[]`. */
@Entity('purchase_invoice_items')
@Index('idx_purchase_invoice_items_purchase_invoice_id', [
  'purchaseInvoiceId',
  'position',
])
export class PurchaseInvoiceItem extends IdOnlyEntity {
  @Column(objectIdColumn)
  purchaseInvoiceId: string;

  @ManyToOne(() => PurchaseInvoice, (invoice) => invoice.products, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'purchase_invoice_id' })
  purchaseInvoice?: Relation<PurchaseInvoice>;

  @Column({ type: 'integer' })
  position: number;

  @Index('idx_purchase_invoice_items_product_id')
  @Column(objectIdColumn)
  productId: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: Relation<Product>;

  @Column({ type: 'varchar' })
  code: string;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  deliveredQuantity: number;

  @Column({ type: 'numeric', transformer: numericTransformer })
  quantity: number;

  @Column({ type: 'numeric', transformer: numericTransformer })
  wholesalePrice: number;

  @Column({ type: 'numeric', transformer: numericTransformer })
  retailPrice: number;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  total: number | null;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  tax: number;

  @Column({ ...objectIdColumn, nullable: true })
  inventoryId: string | null;

  @ManyToOne(() => Inventory, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'inventory_id' })
  inventory?: Relation<Inventory | null>;
}
