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
import { Trip } from './trip.entity.js';

export const TRIP_PRODUCT_STATUSES = [
  'pending',
  'loaded',
  'sold',
  'returned',
] as const;
export type TripProductStatus = (typeof TRIP_PRODUCT_STATUSES)[number];

/** Legacy embedded `Trip.products[]`. */
@Entity('trip_products')
@Index('idx_trip_products_trip_id', ['tripId', 'position'])
export class TripProduct extends IdOnlyEntity {
  @Column(objectIdColumn)
  tripId: string;

  @ManyToOne(() => Trip, (trip) => trip.products, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'trip_id' })
  trip?: Relation<Trip>;

  @Column({ type: 'integer' })
  position: number;

  @Index('idx_trip_products_product_id')
  @Column(objectIdColumn)
  productId: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: Relation<Product>;

  @Column({ type: 'numeric', transformer: numericTransformer })
  quantity: number;

  @Column({ type: 'numeric', transformer: numericTransformer })
  price: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  total: number;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({
    type: 'enum',
    enum: TRIP_PRODUCT_STATUSES,
    enumName: 'trip_product_status',
    default: 'pending',
  })
  status: TripProductStatus;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  returnedQuantity: number;
}
