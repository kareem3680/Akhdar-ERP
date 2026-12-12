import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { JournalEntryLine } from '../journal-entries/journal-entry-line.entity.js';
import { Account } from './account.entity.js';

@Injectable()
export class AccountsRepository {
  constructor(
    @InjectRepository(Account)
    private readonly accounts: Repository<Account>,
    @InjectRepository(JournalEntryLine)
    private readonly lines: Repository<JournalEntryLine>,
  ) {}

  findById(id: string): Promise<Account | null> {
    return this.accounts.findOneBy({ id });
  }

  codeExists(code: string): Promise<boolean> {
    return this.accounts.existsBy({ code });
  }

  create(values: Partial<Account>): Promise<Account> {
    return this.accounts.save(this.accounts.create(values));
  }

  async delete(id: string): Promise<void> {
    await this.accounts.delete({ id });
  }

  isUsed(id: string): Promise<boolean> {
    return this.lines.existsBy({ accountId: id });
  }

  /** The account's lines, oldest entry first, with their entry and its journal. */
  linesOf(id: string): Promise<JournalEntryLine[]> {
    return this.lines.find({
      where: { accountId: id },
      relations: { journalEntry: { journal: true } },
      order: { journalEntry: { createdAt: 'ASC' }, position: 'ASC' },
    });
  }

  page(query: RawQuery): Promise<Page<Account>> {
    return findPage(this.accounts, query, {
      relations: ['parentAccount'],
      scope: (qb, alias) => qb.andWhere(`${alias}.isActive = true`),
    });
  }
}
