import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { JournalEntry } from '../journal-entries/journal-entry.entity.js';
import { Journal } from './journal.entity.js';

@Injectable()
export class JournalsRepository {
  constructor(
    @InjectRepository(Journal)
    private readonly journals: Repository<Journal>,
    @InjectRepository(JournalEntry)
    private readonly entries: Repository<JournalEntry>,
  ) {}

  findById(id: string): Promise<Journal | null> {
    return this.journals.findOneBy({ id });
  }

  codeExists(code: string): Promise<boolean> {
    return this.journals.existsBy({ code });
  }

  create(values: Partial<Journal>): Promise<Journal> {
    return this.journals.save(this.journals.create(values));
  }

  async delete(id: string): Promise<void> {
    await this.journals.delete({ id });
  }

  hasEntries(id: string): Promise<boolean> {
    return this.entries.existsBy({ journalId: id });
  }

  page(query: RawQuery): Promise<Page<Journal>> {
    return findPage(this.journals, query, {});
  }

  /** The journal's entries, first page as legacy listed them, with each line's account. */
  entriesOf(id: string): Promise<Page<JournalEntry>> {
    return findPage(
      this.entries,
      {},
      {
        relations: ['lines', 'lines.account'],
        scope: (qb, alias) =>
          qb.andWhere(`${alias}.journalId = :journalId`, { journalId: id }),
      },
    );
  }
}
