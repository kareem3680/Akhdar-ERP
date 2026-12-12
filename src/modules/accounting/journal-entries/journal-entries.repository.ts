import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  type FindOptionsRelations,
  In,
  Not,
  Repository,
} from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { Account } from '../accounts/account.entity.js';
import { Journal } from '../journals/journal.entity.js';
import { JournalEntryLine } from './journal-entry-line.entity.js';
import { JournalEntry } from './journal-entry.entity.js';

export type EntryLine = Pick<
  JournalEntryLine,
  'accountId' | 'description' | 'debit' | 'credit'
>;

export type EntryChange =
  | { ok: true; entry: JournalEntry }
  | { ok: false; reason: 'missing' | 'posted' };

@Injectable()
export class JournalEntriesRepository {
  constructor(
    @InjectRepository(JournalEntry)
    private readonly entries: Repository<JournalEntry>,
    private readonly dataSource: DataSource,
  ) {}

  journalExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(Journal).existsBy({ id });
  }

  async accountIds(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const accounts = await this.dataSource
      .getRepository(Account)
      .findBy({ id: In(ids) });
    return new Set(accounts.map(({ id }) => id));
  }

  count(): Promise<number> {
    return this.entries.count();
  }

  findById(
    id: string,
    relations: FindOptionsRelations<JournalEntry> = {},
  ): Promise<JournalEntry | null> {
    return this.entries.findOne({
      where: { id },
      relations: { lines: true, ...relations },
    });
  }

  create(values: Partial<JournalEntry>, lines: EntryLine[]) {
    return this.entries.save(
      this.entries.create({
        ...values,
        lines: lines.map((line, position) =>
          this.dataSource.manager.create(JournalEntryLine, {
            ...line,
            position,
          }),
        ),
      }),
    );
  }

  /** Changes an entry that is not posted (lines replaced when given), with it locked. */
  update(
    id: string,
    changes: Partial<JournalEntry>,
    lines: EntryLine[] | undefined,
  ): Promise<EntryChange> {
    return this.dataSource.transaction(async (manager) => {
      const entry = await manager.findOne(JournalEntry, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!entry) return { ok: false, reason: 'missing' };
      if (entry.status === 'posted') return { ok: false, reason: 'posted' };
      if (lines) {
        await manager.delete(JournalEntryLine, { journalEntryId: id });
        await manager.save(
          lines.map((line, position) =>
            manager.create(JournalEntryLine, {
              ...line,
              position,
              journalEntryId: id,
            }),
          ),
        );
      }
      if (Object.keys(changes).length > 0) {
        await manager.update(JournalEntry, { id }, changes);
      }
      return {
        ok: true,
        entry: await manager.findOneOrFail(JournalEntry, {
          where: { id },
          relations: { lines: true },
        }),
      };
    });
  }

  /** Deletes an entry that is not posted. */
  async delete(id: string): Promise<EntryChange> {
    const result = await this.entries.delete({ id, status: Not('posted') });
    if ((result.affected ?? 0) > 0) {
      return { ok: true, entry: { id } as JournalEntry };
    }
    return (await this.entries.existsBy({ id }))
      ? { ok: false, reason: 'posted' }
      : { ok: false, reason: 'missing' };
  }

  /**
   * Posts the entry once: its status becomes `posted` and each line moves its account's
   * amount by `debit − credit`, all in one transaction with the entry and accounts locked.
   */
  post(id: string): Promise<EntryChange> {
    return this.dataSource.transaction(async (manager) => {
      const entry = await manager.findOne(JournalEntry, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!entry) return { ok: false, reason: 'missing' };
      if (entry.status === 'posted') return { ok: false, reason: 'posted' };
      const lines = await manager.findBy(JournalEntryLine, {
        journalEntryId: id,
      });
      const movements = new Map<string, number>();
      for (const line of lines) {
        movements.set(
          line.accountId,
          (movements.get(line.accountId) ?? 0) + line.debit - line.credit,
        );
      }
      const accountIds = [...movements.keys()].sort();
      if (accountIds.length > 0) {
        const accounts = await manager.find(Account, {
          where: { id: In(accountIds) },
          order: { id: 'ASC' },
          lock: { mode: 'pessimistic_write' },
        });
        for (const account of accounts) {
          await manager.update(
            Account,
            { id: account.id },
            { amount: account.amount + (movements.get(account.id) ?? 0) },
          );
        }
      }
      await manager.update(JournalEntry, { id }, { status: 'posted' });
      return {
        ok: true,
        entry: await manager.findOneOrFail(JournalEntry, {
          where: { id },
          relations: { lines: true },
        }),
      };
    });
  }

  page(query: RawQuery): Promise<Page<JournalEntry>> {
    return findPage(this.entries, query, {
      relations: ['journal', 'lines', 'lines.account'],
    });
  }
}
