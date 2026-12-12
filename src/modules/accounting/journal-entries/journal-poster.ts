import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Account } from '../accounts/account.entity.js';
import { Journal } from '../journals/journal.entity.js';
import { JournalEntryLine } from './journal-entry-line.entity.js';
import { JournalEntry } from './journal-entry.entity.js';

export interface AutomaticLine {
  /** The account's name, as the legacy code looked accounts up. */
  account: string;
  description: string;
  debit: number;
  credit: number;
}

/**
 * The journal entries legacy code wrote as a side effect of a business operation (mobile
 * stock created, purchase stocked, sale delivered, ...): a draft entry in the journal of
 * the given type. As in legacy, nothing is written when the journal or an account is not
 * configured, and a failure is logged without undoing the operation that caused it.
 */
@Injectable()
export class JournalPoster {
  private readonly logger = new Logger(JournalPoster.name);

  constructor(
    @InjectRepository(Journal)
    private readonly journals: Repository<Journal>,
    @InjectRepository(Account)
    private readonly accounts: Repository<Account>,
    private readonly dataSource: DataSource,
  ) {}

  async post(journalType: string, lines: AutomaticLine[]): Promise<void> {
    try {
      const debit = lines.reduce((sum, line) => sum + line.debit, 0);
      const credit = lines.reduce((sum, line) => sum + line.credit, 0);
      if (debit !== credit) {
        throw new Error('Total debits must equal total credits');
      }
      const journal = await this.journals.findOneBy({ journalType });
      const names = [...new Set(lines.map((line) => line.account))];
      const accounts = await this.accounts.find({
        where: { name: In(names) },
        order: { createdAt: 'ASC' },
      });
      const byName = new Map<string, Account>();
      for (const account of accounts) {
        if (!byName.has(account.name)) byName.set(account.name, account);
      }
      if (!journal || names.some((name) => !byName.has(name))) {
        this.logger.log('Journal or accounts not configured, entry skipped', {
          journalType,
        });
        return;
      }
      await this.dataSource.transaction(async (manager) => {
        const entry = await manager.save(
          manager.create(JournalEntry, { journalId: journal.id }),
        );
        await manager.save(
          lines.map((line, position) =>
            manager.create(JournalEntryLine, {
              journalEntryId: entry.id,
              position,
              accountId: byName.get(line.account)?.id,
              description: line.description,
              debit: line.debit,
              credit: line.credit,
            }),
          ),
        );
      });
    } catch (error) {
      this.logger.error('Automatic journal entry failed', {
        journalType,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
