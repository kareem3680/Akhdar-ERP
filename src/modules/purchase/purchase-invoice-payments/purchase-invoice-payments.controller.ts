import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import type { User } from '../../identity/users/user.entity.js';
import { CreatePurchasePaymentDto } from './create-purchase-payment.dto.js';
import { PurchaseInvoicePaymentsService } from './purchase-invoice-payments.service.js';

const invoiceId = new ObjectIdPipe('Invalid invoice ID format');

@Controller('purchase-invoice-payments')
@Roles('admin', 'CEO')
export class PurchaseInvoicePaymentsController {
  constructor(private readonly payments: PurchaseInvoicePaymentsService) {}

  @Post('pay/:invoiceId')
  async pay(
    @CurrentUser() user: User,
    @Param('invoiceId', invoiceId) id: string,
    @Body() body: CreatePurchasePaymentDto,
  ) {
    return {
      message: 'Payment recorded successfully',
      data: await this.payments.pay(id, body, user),
    };
  }

  @Get('stats/:invoiceId')
  async stats(
    @CurrentUser() user: User,
    @Param('invoiceId', invoiceId) id: string,
  ) {
    return {
      message: 'Payment statistics retrieved successfully',
      data: await this.payments.stats(id, user),
    };
  }

  @Get(':invoiceId')
  async list(
    @CurrentUser() user: User,
    @Param('invoiceId', invoiceId) id: string,
    @Query() query: RawQuery,
  ) {
    return {
      message: 'Payments retrieved successfully',
      ...(await this.payments.list(id, query, user)),
    };
  }
}
