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
import { User } from '../../identity/users/user.entity.js';
import { Stock } from './stock.entity.js';

export const STOCK_TRANSACTION_TYPES = [
  'purchase',
  'sale',
  'adjustment',
  'transfer',
  'return',
] as const;
export type StockTransactionType = (typeof STOCK_TRANSACTION_TYPES)[number];

/** Legacy embedded `Stock.transactions[]`; `position` keeps the array order. */
@Entity('stock_transactions')
@Index('idx_stock_transactions_stock_id', ['stockId', 'position'])
export class StockTransaction extends IdOnlyEntity {
  @Column(objectIdColumn)
  stockId: string;

  @ManyToOne(() => Stock, (stock) => stock.transactions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'stock_id' })
  stock?: Relation<Stock>;

  @Column({ type: 'integer' })
  position: number;

  @Column({
    type: 'enum',
    enum: STOCK_TRANSACTION_TYPES,
    enumName: 'stock_transaction_type',
    nullable: true,
  })
  type: StockTransactionType | null;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  quantity: number | null;

  /** Polymorphic in the legacy model (no `ref`), so it carries no foreign key. */
  @Column({ ...objectIdColumn, nullable: true })
  referenceId: string | null;

  @Column({ type: 'varchar', nullable: true })
  referenceType: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ ...objectIdColumn, nullable: true })
  performedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'performed_by_id' })
  performedBy?: Relation<User | null>;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  date: Date;
}
