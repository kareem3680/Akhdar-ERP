import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import { TripInvoicesService } from './trip-invoices.service.js';

@Controller('trip-invoices')
@Roles('admin', 'CEO')
export class TripInvoicesController {
  constructor(private readonly invoices: TripInvoicesService) {}

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Trip invoices fetched successfully',
      ...(await this.invoices.list(query)),
    };
  }

  @Post(':saleOrderId')
  async create(
    @Param('saleOrderId', new ObjectIdPipe('Invalid sale order ID format'))
    saleOrderId: string,
  ) {
    return {
      message: 'Trip invoice created successfully',
      data: await this.invoices.create(saleOrderId),
    };
  }
}
