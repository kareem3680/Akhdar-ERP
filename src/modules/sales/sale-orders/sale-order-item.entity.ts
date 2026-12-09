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
import { SaleOrder } from './sale-order.entity.js';

/** Legacy embedded `SaleOrder.products[]`. */
@Entity('sale_order_items')
@Index('idx_sale_order_items_sale_order_id', ['saleOrderId', 'position'])
export class SaleOrderItem extends IdOnlyEntity {
  @Column(objectIdColumn)
  saleOrderId: string;

  @ManyToOne(() => SaleOrder, (order) => order.products, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'sale_order_id' })
  saleOrder?: Relation<SaleOrder>;

  @Column({ type: 'integer' })
  position: number;

  @Index('idx_sale_order_items_product_id')
  @Column(objectIdColumn)
  productId: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: Relation<Product>;

  @Column({ type: 'varchar' })
  name: string;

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

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  total: number | null;

  @Column({ ...objectIdColumn, nullable: true })
  inventoryId: string | null;

  @ManyToOne(() => Inventory, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'inventory_id' })
  inventory?: Relation<Inventory | null>;
}
