import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import type {
  CreateJournalEntryDto,
  JournalEntryLineDto,
  UpdateJournalEntryDto,
} from './journal-entry.dto.js';
import type { JournalEntry } from './journal-entry.entity.js';
import { toJournalEntryResponse } from './journal-entry.response.js';
import {
  type EntryChange,
  type EntryLine,
  JournalEntriesRepository,
} from './journal-entries.repository.js';

/** Differences below this are binary rounding, not an unbalanced entry. */
const TOLERANCE = 1e-6;

const notFound = (id: string) =>
  new ApiError(
    `🛑 No journal entry found with ID: ${id}`,
    HttpStatus.NOT_FOUND,
  );

@Injectable()
export class JournalEntriesService {
  constructor(private readonly entries: JournalEntriesRepository) {}

  async create(dto: CreateJournalEntryDto) {
    await this.checkJournal(dto.journalId);
    const lines = await this.lines(dto.lines);
    const entry = await this.entries.create(
      {
        journalId: dto.journalId,
        reference:
          dto.reference ||
          `JE-${Date.now()}-${(await this.entries.count()) + 1}`,
        notes: dto.notes ?? null,
        ...(dto.date ? { date: new Date(dto.date) } : {}),
      },
      lines,
    );
    return toJournalEntryResponse(entry);
  }

  async list(query: RawQuery) {
    const page = await this.entries.page(query);
    return {
      data: pickFields(
        page.data.map((entry) => toJournalEntryResponse(entry)),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const entry = await this.entries.findById(id, {
      journal: true,
      lines: { account: true },
    });
    if (!entry) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return toJournalEntryResponse(entry, true);
  }

  async update(id: string, dto: UpdateJournalEntryDto) {
    if (!(await this.entries.findById(id))) throw notFound(id);
    const changes: Partial<JournalEntry> = {};
    if (dto.journalId !== undefined) {
      await this.checkJournal(dto.journalId);
      changes.journalId = dto.journalId;
    }
    if (dto.reference !== undefined) changes.reference = dto.reference;
    if (dto.notes !== undefined) changes.notes = dto.notes;
    if (dto.date !== undefined) changes.date = new Date(dto.date);
    if (dto.status !== undefined) changes.status = dto.status;
    const lines = dto.lines ? await this.lines(dto.lines) : undefined;
    return toJournalEntryResponse(
      this.changed(await this.entries.update(id, changes, lines), id, 'update'),
    );
  }

  async delete(id: string): Promise<void> {
    this.changed(await this.entries.delete(id), id, 'delete');
  }

  async post(id: string) {
    const result = await this.entries.post(id);
    if (!result.ok && result.reason === 'posted') {
      throw new ApiError(
        '🛑 Journal entry already posted',
        HttpStatus.BAD_REQUEST,
      );
    }
    return toJournalEntryResponse(this.changed(result, id, 'post'));
  }

  private changed(
    result: EntryChange,
    id: string,
    action: 'update' | 'delete' | 'post',
  ): JournalEntry {
    if (result.ok) return result.entry;
    if (result.reason === 'missing') throw notFound(id);
    throw new ApiError(
      `🛑 Cannot ${action} posted journal entry`,
      HttpStatus.BAD_REQUEST,
    );
  }

  private async checkJournal(journalId: string): Promise<void> {
    if (!(await this.entries.journalExists(journalId))) {
      throw new ApiError(
        `🛑 No journal found with ID: ${journalId}`,
        HttpStatus.NOT_FOUND,
      );
    }
  }

  /** The lines as stored, after the legacy checks: every account exists, and debits equal credits. */
  private async lines(lines: JournalEntryLineDto[]): Promise<EntryLine[]> {
    const known = await this.entries.accountIds(
      lines.map((line) => line.accountId),
    );
    const missing = lines.find((line) => !known.has(line.accountId));
    if (missing) {
      throw new ApiError(
        `🛑 No account found with ID: ${missing.accountId}`,
        HttpStatus.NOT_FOUND,
      );
    }
    const stored = lines.map((line) => ({
      accountId: line.accountId,
      description: line.description?.trim() ?? null,
      debit: line.debit ?? 0,
      credit: line.credit ?? 0,
    }));
    const debit = stored.reduce((sum, line) => sum + line.debit, 0);
    const credit = stored.reduce((sum, line) => sum + line.credit, 0);
    if (Math.abs(debit - credit) > TOLERANCE) {
      throw new ApiError(
        'Total debits must equal total credits',
        HttpStatus.BAD_REQUEST,
      );
    }
    return stored;
  }
}
