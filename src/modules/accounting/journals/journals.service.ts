import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import { toJournalEntryResponse } from '../journal-entries/journal-entry.response.js';
import type { CreateJournalDto } from './create-journal.dto.js';
import type { Journal } from './journal.entity.js';
import { toJournalResponse } from './journal.response.js';
import { JournalsRepository } from './journals.repository.js';

const CODE_TAKEN = '🛑 Journal code already exists';

@Injectable()
export class JournalsService {
  constructor(private readonly journals: JournalsRepository) {}

  async create(dto: CreateJournalDto) {
    if (await this.journals.codeExists(dto.code)) {
      throw new ApiError(CODE_TAKEN, HttpStatus.BAD_REQUEST);
    }
    try {
      return toJournalResponse(
        await this.journals.create({
          name: dto.name,
          journalType: dto.journalType,
          code: dto.code,
        }),
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(CODE_TAKEN, HttpStatus.BAD_REQUEST);
      }
      throw error;
    }
  }

  async list(query: RawQuery) {
    const page = await this.journals.page(query);
    return {
      data: pickFields(page.data.map(toJournalResponse), query.fields),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async delete(id: string): Promise<void> {
    await this.find(id);
    if (await this.journals.hasEntries(id)) {
      throw new ApiError(
        '🛑 Cannot delete journal with existing entries',
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.journals.delete(id);
  }

  async entries(id: string) {
    const journal = await this.find(id);
    const page = await this.journals.entriesOf(id);
    return {
      journal: toJournalResponse(journal),
      entries: page.data.map((entry) => toJournalEntryResponse(entry)),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  private async find(id: string): Promise<Journal> {
    const journal = await this.journals.findById(id);
    if (!journal) {
      throw new ApiError(
        `🛑 No journal found with ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return journal;
  }
}
