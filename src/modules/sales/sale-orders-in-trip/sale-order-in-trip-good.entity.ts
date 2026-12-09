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
import { SaleOrderInTrip } from './sale-order-in-trip.entity.js';

/** Legacy embedded `SaleOrderInTrip.goods[]`. */
@Entity('sale_order_in_trip_goods')
@Index('idx_sale_order_in_trip_goods_order_id', [
  'saleOrderInTripId',
  'position',
])
export class SaleOrderInTripGood extends IdOnlyEntity {
  @Column(objectIdColumn)
  saleOrderInTripId: string;

  @ManyToOne(() => SaleOrderInTrip, (order) => order.goods, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'sale_order_in_trip_id' })
  saleOrderInTrip?: Relation<SaleOrderInTrip>;

  @Column({ type: 'integer' })
  position: number;

  @Index('idx_sale_order_in_trip_goods_product_id')
  @Column(objectIdColumn)
  productId: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: Relation<Product>;

  @Column({ type: 'varchar', nullable: true })
  code: string | null;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  unit: number | null;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  wholesalePrice: number | null;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  discount: number | null;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  total: number | null;
}
