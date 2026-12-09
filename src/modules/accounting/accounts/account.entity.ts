import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import {
  BaseEntity,
  numericTransformer,
  objectIdColumn,
} from '../../../shared/database/base.entity.js';

export const ACCOUNT_TYPES = [
  'asset',
  'liability',
  'equity',
  'revenue',
  'expense',
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

// Narrower than the shared currency list in the legacy model.
export const ACCOUNT_CURRENCIES = ['EGP', 'USD', 'EUR'] as const;
export type AccountCurrency = (typeof ACCOUNT_CURRENCIES)[number];

@Entity('accounts')
export class Account extends BaseEntity {
  @Column({ type: 'varchar' })
  name: string;

  @Index('uq_accounts_code', { unique: true })
  @Column({ type: 'varchar' })
  code: string;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  amount: number;

  @Index('idx_accounts_type')
  @Column({ type: 'enum', enum: ACCOUNT_TYPES, enumName: 'account_type' })
  type: AccountType;

  @Column({ type: 'varchar', nullable: true })
  subtype: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Index('idx_accounts_is_active')
  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Index('idx_accounts_parent_account_id')
  @Column({ ...objectIdColumn, nullable: true })
  parentAccountId: string | null;

  @ManyToOne(() => Account, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parent_account_id' })
  parentAccount?: Relation<Account | null>;

  @Column({
    type: 'enum',
    enum: ACCOUNT_CURRENCIES,
    enumName: 'account_currency',
    default: 'EGP',
  })
  currency: AccountCurrency;
}
