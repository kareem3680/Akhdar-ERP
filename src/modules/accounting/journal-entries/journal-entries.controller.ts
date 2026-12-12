import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import {
  CreateJournalEntryDto,
  UpdateJournalEntryDto,
} from './journal-entry.dto.js';
import { JournalEntriesService } from './journal-entries.service.js';

const entryId = new ObjectIdPipe('Invalid journal entry ID format');

@Controller('journal-entries')
@Roles('admin', 'CEO')
export class JournalEntriesController {
  constructor(private readonly entries: JournalEntriesService) {}

  @Post()
  async create(@Body() body: CreateJournalEntryDto) {
    return {
      message: 'Journal entry created successfully',
      data: await this.entries.create(body),
    };
  }

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Journal entries fetched successfully',
      ...(await this.entries.list(query)),
    };
  }

  @Post('post/:journalEntryId')
  @HttpCode(HttpStatus.OK)
  async post(@Param('journalEntryId', entryId) id: string) {
    return {
      message: 'Journal entry posted successfully',
      data: await this.entries.post(id),
    };
  }

  @Get(':journalEntryId')
  async get(@Param('journalEntryId', entryId) id: string) {
    return {
      message: 'Journal entry retrieved successfully',
      data: await this.entries.get(id),
    };
  }

  @Patch(':journalEntryId')
  async update(
    @Param('journalEntryId', entryId) id: string,
    @Body() body: UpdateJournalEntryDto,
  ) {
    return {
      message: 'Journal entry updated successfully',
      data: await this.entries.update(id, body),
    };
  }

  @Delete(':journalEntryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('journalEntryId', entryId) id: string): Promise<void> {
    await this.entries.delete(id);
  }
}
