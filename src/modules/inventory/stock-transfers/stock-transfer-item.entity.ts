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
import { Product } from '../../product/products/product.entity.js';
import { StockTransfer } from './stock-transfer.entity.js';

/** Legacy embedded `StockTransfer.products[]`. */
@Entity('stock_transfer_items')
@Index('idx_stock_transfer_items_transfer_id', ['transferId', 'position'])
export class StockTransferItem extends IdOnlyEntity {
  @Column(objectIdColumn)
  transferId: string;

  @ManyToOne(() => StockTransfer, (transfer) => transfer.products, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'transfer_id' })
  transfer?: Relation<StockTransfer>;

  @Column({ type: 'integer' })
  position: number;

  @Index('idx_stock_transfer_items_product_id')
  @Column(objectIdColumn)
  productId: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: Relation<Product>;

  @Column({ type: 'numeric', transformer: numericTransformer })
  unit: number;

  @Column({ type: 'varchar', nullable: true })
  name: string | null;

  @Column({ type: 'varchar', nullable: true })
  code: string | null;
}
