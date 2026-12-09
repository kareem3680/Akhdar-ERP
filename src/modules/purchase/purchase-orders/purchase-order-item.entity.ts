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
import { PurchaseOrder } from './purchase-order.entity.js';

/** Legacy embedded `PurchaseOrder.products[]`. */
@Entity('purchase_order_items')
@Index('idx_purchase_order_items_purchase_order_id', [
  'purchaseOrderId',
  'position',
])
export class PurchaseOrderItem extends IdOnlyEntity {
  @Column(objectIdColumn)
  purchaseOrderId: string;

  @ManyToOne(() => PurchaseOrder, (order) => order.products, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'purchase_order_id' })
  purchaseOrder?: Relation<PurchaseOrder>;

  @Column({ type: 'integer' })
  position: number;

  @Index('idx_purchase_order_items_product_id')
  @Column(objectIdColumn)
  productId: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: Relation<Product>;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'numeric', transformer: numericTransformer })
  quantity: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  deliveredQuantity: number;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  remainingQuantity: number | null;

  @Column({ type: 'numeric', transformer: numericTransformer })
  wholesalePrice: number;

  @Column({ type: 'numeric', transformer: numericTransformer })
  retailPrice: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  discount: number;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  total: number | null;

  @Column({ ...objectIdColumn, nullable: true })
  inventoryId: string | null;

  @ManyToOne(() => Inventory, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'inventory_id' })
  inventory?: Relation<Inventory | null>;
}
