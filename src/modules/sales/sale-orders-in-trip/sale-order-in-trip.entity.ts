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
  IdOnlyEntity,
  numericTransformer,
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { Customer } from '../../customer/customers/customer.entity.js';
import { SaleOrderInTripGood } from './sale-order-in-trip-good.entity.js';

/** The legacy collection has no timestamps and does not record its trip. */
@Entity('sale_orders_in_trip')
export class SaleOrderInTrip extends IdOnlyEntity {
  @Index('idx_sale_orders_in_trip_customer_id')
  @Column(objectIdColumn)
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer?: Relation<Customer>;

  @Column({ type: 'timestamptz', nullable: true })
  orderDate: Date | null;

  @OneToMany(() => SaleOrderInTripGood, (good) => good.saleOrderInTrip, {
    cascade: true,
  })
  goods?: Relation<SaleOrderInTripGood[]>;

  @Column({ type: 'integer', nullable: true })
  orderNumber: number | null;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  total: number | null;
}
