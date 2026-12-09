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
  BaseEntity,
  numericTransformer,
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { MobileStock } from '../../inventory/mobile-stocks/mobile-stock.entity.js';
import { Representative } from '../../organization/representatives/representative.entity.js';
import { TripProduct } from './trip-product.entity.js';

@Entity('trips')
export class Trip extends BaseEntity {
  @Index('idx_trips_representative_id')
  @Column(objectIdColumn)
  representativeId: string;

  @ManyToOne(() => Representative, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'representative_id' })
  representative?: Relation<Representative>;

  @Index('idx_trips_car_id')
  @Column(objectIdColumn)
  carId: string;

  @ManyToOne(() => MobileStock, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'car_id' })
  car?: Relation<MobileStock>;

  @Column({ type: 'varchar', nullable: true })
  driver: string | null;

  @Column({ type: 'varchar', nullable: true })
  location: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  date: Date | null;

  /** Legacy field name, misspelling included. */
  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  expenseses: number | null;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  sales: number | null;

  /** Free text in the legacy model; the services write `inprogress` and `completed`. */
  @Index('idx_trips_status')
  @Column({ type: 'varchar', default: 'inprogress' })
  status: string;

  @Column({ type: 'integer', nullable: true })
  tripNumber: number | null;

  @OneToMany(() => TripProduct, (product) => product.trip, { cascade: true })
  products?: Relation<TripProduct[]>;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  totalProductsValue: number;

  @Column({ type: 'timestamptz', nullable: true })
  loadedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;
}
