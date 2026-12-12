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
import { PayInstallmentDto } from './loan-installment.dto.js';
import { LoanInstallmentsService } from './loan-installments.service.js';

const installmentId = new ObjectIdPipe('Invalid installment ID format');

@Controller('loan-installments')
@Roles('admin', 'CEO')
export class LoanInstallmentsController {
  constructor(private readonly installments: LoanInstallmentsService) {}

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Loan installments fetched successfully',
      ...(await this.installments.list(query)),
    };
  }

  @Get('overdue')
  async overdue(@Query() query: RawQuery) {
    return {
      message: 'Overdue installments fetched successfully',
      ...(await this.installments.overdue(query)),
    };
  }

  @Post('pay/:installmentId')
  @HttpCode(HttpStatus.OK)
  async pay(
    @Param('installmentId', installmentId) id: string,
    @Body() body: PayInstallmentDto,
  ) {
    return {
      message: 'Installment paid successfully',
      data: await this.installments.pay(id, body),
    };
  }

  @Get(':installmentId')
  async get(@Param('installmentId', installmentId) id: string) {
    return {
      message: 'Installment retrieved successfully',
      data: await this.installments.get(id),
    };
  }

  @Delete(':installmentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @Param('installmentId', installmentId) id: string,
  ): Promise<void> {
    await this.installments.delete(id);
  }
}
