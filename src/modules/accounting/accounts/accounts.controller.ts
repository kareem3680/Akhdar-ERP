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
import { AccountsService } from './accounts.service.js';
import { CreateAccountDto } from './create-account.dto.js';

const accountId = new ObjectIdPipe('Invalid account ID format');

@Controller('accounts')
@Roles('admin', 'CEO')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Post()
  async create(@Body() body: CreateAccountDto) {
    return {
      message: 'Account created successfully',
      data: await this.accounts.create(body),
    };
  }

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Accounts fetched successfully',
      ...(await this.accounts.list(query)),
    };
  }

  @Get('journal-entries/:accountId')
  async entries(@Param('accountId', accountId) id: string) {
    return {
      message: 'Account journal entries fetched successfully',
      ...(await this.accounts.entries(id)),
    };
  }

  @Get('balance/:accountId')
  async balance(@Param('accountId', accountId) id: string) {
    return {
      message: 'Account balance retrieved successfully',
      data: await this.accounts.balance(id),
    };
  }

  @Delete(':accountId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('accountId', accountId) id: string): Promise<void> {
    await this.accounts.delete(id);
  }
}
