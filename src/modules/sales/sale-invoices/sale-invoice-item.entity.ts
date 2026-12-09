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
import { SaleInvoice } from './sale-invoice.entity.js';

/** Legacy embedded `SaleInvoice.products[]`. */
@Entity('sale_invoice_items')
@Index('idx_sale_invoice_items_sale_invoice_id', ['saleInvoiceId', 'position'])
export class SaleInvoiceItem extends IdOnlyEntity {
  @Column(objectIdColumn)
  saleInvoiceId: string;

  @ManyToOne(() => SaleInvoice, (invoice) => invoice.products, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'sale_invoice_id' })
  saleInvoice?: Relation<SaleInvoice>;

  @Column({ type: 'integer' })
  position: number;

  @Index('idx_sale_invoice_items_product_id')
  @Column(objectIdColumn)
  productId: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: Relation<Product>;

  @Column({ type: 'varchar' })
  code: string;

  @Column({ type: 'numeric', transformer: numericTransformer })
  quantity: number;

  @Column({ type: 'numeric', transformer: numericTransformer })
  wholesalePrice: number;

  @Column({ type: 'numeric', transformer: numericTransformer })
  retailPrice: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  discount: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  tax: number;

  @Column({ type: 'numeric', transformer: numericTransformer })
  total: number;

  @Column({ ...objectIdColumn, nullable: true })
  inventoryId: string | null;

  @ManyToOne(() => Inventory, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'inventory_id' })
  inventory?: Relation<Inventory | null>;
}
