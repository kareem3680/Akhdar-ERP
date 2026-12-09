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
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { Journal } from '../journals/journal.entity.js';
import { JournalEntryLine } from './journal-entry-line.entity.js';

export const JOURNAL_ENTRY_STATUSES = ['draft', 'posted', 'void'] as const;
export type JournalEntryStatus = (typeof JOURNAL_ENTRY_STATUSES)[number];

@Entity('journal_entries')
export class JournalEntry extends BaseEntity {
  @Index('idx_journal_entries_journal_id')
  @Column(objectIdColumn)
  journalId: string;

  @ManyToOne(() => Journal, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'journal_id' })
  journal?: Relation<Journal>;

  @OneToMany(() => JournalEntryLine, (line) => line.journalEntry, {
    cascade: true,
  })
  lines?: Relation<JournalEntryLine[]>;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  date: Date;

  @Column({ type: 'varchar', nullable: true })
  reference: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({
    type: 'enum',
    enum: JOURNAL_ENTRY_STATUSES,
    enumName: 'journal_entry_status',
    default: 'draft',
  })
  status: JournalEntryStatus;
}
