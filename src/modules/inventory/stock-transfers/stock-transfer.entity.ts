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
import { User } from '../../identity/users/user.entity.js';
import { Inventory } from '../inventories/inventory.entity.js';
import { MobileStock } from '../mobile-stocks/mobile-stock.entity.js';
import { StockTransferItem } from './stock-transfer-item.entity.js';

export const STOCK_TRANSFER_STATUSES = [
  'draft',
  'shipping',
  'delivered',
  'cancelled',
] as const;
export type StockTransferStatus = (typeof STOCK_TRANSFER_STATUSES)[number];

@Entity('stock_transfers')
export class StockTransfer extends BaseEntity {
  @Column({
    type: 'enum',
    enum: STOCK_TRANSFER_STATUSES,
    enumName: 'stock_transfer_status',
    default: 'delivered',
  })
  status: StockTransferStatus;

  @Index('uq_stock_transfers_reference', { unique: true })
  @Column({ type: 'varchar' })
  reference: string;

  @Index('idx_stock_transfers_from_id')
  @Column(objectIdColumn)
  fromId: string;

  @ManyToOne(() => Inventory, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'from_id' })
  from?: Relation<Inventory>;

  @Index('idx_stock_transfers_to_id')
  @Column({ ...objectIdColumn, nullable: true })
  toId: string | null;

  @ManyToOne(() => Inventory, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'to_id' })
  to?: Relation<Inventory | null>;

  @Index('idx_stock_transfers_to_mobile_stock_id')
  @Column({ ...objectIdColumn, nullable: true })
  toMobileStockId: string | null;

  @ManyToOne(() => MobileStock, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'to_mobile_stock_id' })
  toMobileStock?: Relation<MobileStock | null>;

  @OneToMany(() => StockTransferItem, (item) => item.transfer, {
    cascade: true,
  })
  products?: Relation<StockTransferItem[]>;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  shippingCost: number;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ ...objectIdColumn, nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: Relation<User | null>;

  @Column({ ...objectIdColumn, nullable: true })
  approvedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy?: Relation<User | null>;
}
