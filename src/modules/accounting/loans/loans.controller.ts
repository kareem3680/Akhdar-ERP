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
import { CurrentUser } from '@nestjs/authentication';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import type { User } from '../../identity/users/user.entity.js';
import { CreateLoanDto, UpdateLoanDto } from './loan.dto.js';
import { LoansService } from './loans.service.js';

const loanId = new ObjectIdPipe('Invalid loan ID format');

@Controller('loans')
@Roles('admin', 'CEO')
export class LoansController {
  constructor(private readonly loans: LoansService) {}

  @Post()
  async create(@CurrentUser() user: User, @Body() body: CreateLoanDto) {
    return {
      message: 'Loan created successfully',
      data: await this.loans.create(body, user),
    };
  }

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Loans fetched successfully',
      ...(await this.loans.list(query)),
    };
  }

  @Post('approve/:loanId')
  @HttpCode(HttpStatus.OK)
  async approve(
    @CurrentUser() user: User,
    @Param('loanId', loanId) id: string,
  ) {
    return {
      message: 'Loan approved successfully',
      data: await this.loans.approve(id, user),
    };
  }

  @Get('summary/:loanId')
  async summary(@Param('loanId', loanId) id: string) {
    return {
      message: 'Loan summary retrieved successfully',
      data: await this.loans.summary(id),
    };
  }

  @Get(':loanId')
  async get(@Param('loanId', loanId) id: string) {
    return {
      message: 'Loan retrieved successfully',
      data: await this.loans.get(id),
    };
  }

  @Patch(':loanId')
  async update(
    @Param('loanId', loanId) id: string,
    @Body() body: UpdateLoanDto,
  ) {
    return {
      message: 'Loan updated successfully',
      data: await this.loans.update(id, body),
    };
  }

  @Delete(':loanId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('loanId', loanId) id: string): Promise<void> {
    await this.loans.delete(id);
  }
}
