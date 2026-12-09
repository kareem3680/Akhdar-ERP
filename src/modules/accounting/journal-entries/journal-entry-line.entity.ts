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
import { Account } from '../accounts/account.entity.js';
import { JournalEntry } from './journal-entry.entity.js';

/** Legacy embedded `JournalEntry.lines[]`. */
@Entity('journal_entry_lines')
@Index('idx_journal_entry_lines_journal_entry_id', [
  'journalEntryId',
  'position',
])
export class JournalEntryLine extends IdOnlyEntity {
  @Column(objectIdColumn)
  journalEntryId: string;

  @ManyToOne(() => JournalEntry, (entry) => entry.lines, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'journal_entry_id' })
  journalEntry?: Relation<JournalEntry>;

  @Column({ type: 'integer' })
  position: number;

  @Index('idx_journal_entry_lines_account_id')
  @Column(objectIdColumn)
  accountId: string;

  @ManyToOne(() => Account, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'account_id' })
  account?: Relation<Account>;

  @Column({ type: 'varchar', nullable: true })
  description: string | null;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  debit: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  credit: number;
}
