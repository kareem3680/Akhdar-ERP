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
import { Can } from '@nestjs/authorization';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import type { User } from '../../identity/users/user.entity.js';
import {
  CreateSaleInvoiceDto,
  SaleInvoicePaymentDto,
  UpdateSaleInvoiceDto,
} from './dto/sale-invoice.dto.js';
import { SaleInvoicesService } from './sale-invoices.service.js';

const invoiceId = new ObjectIdPipe('Invalid Invoice ID Format');
const saleOrderId = new ObjectIdPipe('Invalid Sale Order ID format');

/** Reads need sign-in only; non-admins see their organizations' invoices. */
@Controller('sale-invoices')
export class SaleInvoicesController {
  constructor(private readonly invoices: SaleInvoicesService) {}

  @Get()
  @Can.Anyone()
  async list(@CurrentUser() user: User, @Query() query: RawQuery) {
    return {
      message: 'Sale invoices fetched successfully',
      ...(await this.invoices.list(query, user)),
    };
  }

  @Post('payments/:id')
  @Roles('admin', 'employee')
  @HttpCode(HttpStatus.OK)
  async pay(
    @CurrentUser() user: User,
    @Param('id', invoiceId) id: string,
    @Body() body: SaleInvoicePaymentDto,
  ) {
    return {
      message: 'Payment recorded successfully',
      data: await this.invoices.pay(id, body.amount, user),
    };
  }

  @Post(':saleOrderId')
  @Roles('admin', 'employee')
  async create(
    @CurrentUser() user: User,
    @Param('saleOrderId', saleOrderId) id: string,
    @Body() body: CreateSaleInvoiceDto,
  ) {
    return {
      message: 'Sale invoice created successfully',
      data: await this.invoices.create(id, body, user),
    };
  }

  @Get(':id')
  @Can.Anyone()
  async get(@CurrentUser() user: User, @Param('id', invoiceId) id: string) {
    return {
      message: 'Sale invoice retrieved successfully',
      data: await this.invoices.get(id, user),
    };
  }

  @Patch(':id')
  @Roles('admin', 'employee')
  async update(
    @CurrentUser() user: User,
    @Param('id', invoiceId) id: string,
    @Body() body: UpdateSaleInvoiceDto,
  ) {
    return {
      message: 'Sale invoice updated successfully',
      data: await this.invoices.update(id, body, user),
    };
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentUser() user: User,
    @Param('id', invoiceId) id: string,
  ): Promise<void> {
    await this.invoices.delete(id, user);
  }
}
