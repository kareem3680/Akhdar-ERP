import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import { CreateJournalDto } from './create-journal.dto.js';
import { JournalsService } from './journals.service.js';

const journalId = new ObjectIdPipe('Invalid journal ID format');

@Controller('journals')
@Roles('admin', 'CEO')
export class JournalsController {
  constructor(private readonly journals: JournalsService) {}

  @Post()
  async create(@Body() body: CreateJournalDto) {
    return {
      message: 'Journal created successfully',
      data: await this.journals.create(body),
    };
  }

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Journals fetched successfully',
      ...(await this.journals.list(query)),
    };
  }

  @Get('entries/:journalId')
  async entries(@Param('journalId', journalId) id: string) {
    return {
      message: 'Journal entries fetched successfully',
      ...(await this.journals.entries(id)),
    };
  }

  @Delete(':journalId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('journalId', journalId) id: string): Promise<void> {
    await this.journals.delete(id);
  }
}
