import {
  Body,
  Controller,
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
import { PayPayrollDto, UpdatePayrollDto } from './payroll.dto.js';
import { PayrollsService } from './payrolls.service.js';

const payrollId = new ObjectIdPipe('Invalid payroll ID format');

@Controller('payrolls')
@Roles('admin', 'CEO')
export class PayrollsController {
  constructor(private readonly payrolls: PayrollsService) {}

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Payrolls fetched successfully',
      ...(await this.payrolls.list(query)),
    };
  }

  @Get('employee/:employeeId')
  async history(
    @Param('employeeId', new ObjectIdPipe('Invalid employee ID format'))
    employeeId: string,
  ) {
    return {
      message: 'Employee payroll history fetched successfully',
      ...(await this.payrolls.history(employeeId)),
    };
  }

  @Post('pay/:payrollId')
  @HttpCode(HttpStatus.OK)
  async pay(
    @Param('payrollId', payrollId) id: string,
    @Body() body: PayPayrollDto,
  ) {
    return {
      message: 'Payroll paid successfully',
      data: await this.payrolls.pay(id, body),
    };
  }

  @Patch(':payrollId')
  async update(
    @Param('payrollId', payrollId) id: string,
    @Body() body: UpdatePayrollDto,
  ) {
    return {
      message: 'Payroll updated successfully',
      data: await this.payrolls.update(id, body),
    };
  }
}
