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
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { SaleOrderInTrip } from '../../sales/sale-orders-in-trip/sale-order-in-trip.entity.js';

@Entity('trip_invoices')
export class TripInvoice extends IdOnlyEntity {
  @Index('idx_trip_invoices_sale_order_id')
  @Column({ ...objectIdColumn, nullable: true })
  saleOrderId: string | null;

  @ManyToOne(() => SaleOrderInTrip, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'sale_order_id' })
  saleOrder?: Relation<SaleOrderInTrip | null>;
}
