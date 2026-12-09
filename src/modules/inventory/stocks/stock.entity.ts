import {
  Check,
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
import { Product } from '../../product/products/product.entity.js';
import { Inventory } from '../inventories/inventory.entity.js';
import { MobileStock } from '../mobile-stocks/mobile-stock.entity.js';
import { StockTransaction } from './stock-transaction.entity.js';

export const STOCK_STATUSES = [
  'in-stock',
  'low-stock',
  'out-of-stock',
  'overstock',
] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];

@Entity('stocks')
@Check(
  'chk_stocks_one_location',
  '(inventory_id IS NULL) <> (mobile_stock_id IS NULL)',
)
@Index('uq_stocks_product_inventory', ['productId', 'inventoryId'], {
  unique: true,
  where: 'inventory_id IS NOT NULL',
})
@Index('uq_stocks_product_mobile_stock', ['productId', 'mobileStockId'], {
  unique: true,
  where: 'mobile_stock_id IS NOT NULL',
})
export class Stock extends BaseEntity {
  @Column(objectIdColumn)
  productId: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: Relation<Product>;

  @Index('idx_stocks_inventory_id')
  @Column({ ...objectIdColumn, nullable: true })
  inventoryId: string | null;

  @ManyToOne(() => Inventory, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'inventory_id' })
  inventory?: Relation<Inventory | null>;

  @Index('idx_stocks_mobile_stock_id')
  @Column({ ...objectIdColumn, nullable: true })
  mobileStockId: string | null;

  @ManyToOne(() => MobileStock, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'mobile_stock_id' })
  mobileStock?: Relation<MobileStock | null>;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  quantity: number;

  @Column({ type: 'numeric', default: 10, transformer: numericTransformer })
  minQuantity: number;

  @Column({ type: 'numeric', default: 1000, transformer: numericTransformer })
  maxQuantity: number;

  @Column({
    type: 'enum',
    enum: STOCK_STATUSES,
    enumName: 'stock_status',
    default: 'in-stock',
  })
  status: StockStatus;

  @Column({ ...objectIdColumn, nullable: true })
  lastUpdatedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'last_updated_by_id' })
  lastUpdatedBy?: Relation<User | null>;

  @OneToMany(() => StockTransaction, (transaction) => transaction.stock, {
    cascade: true,
  })
  transactions?: Relation<StockTransaction[]>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
