import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import { CreateSaleOrderInTripDto } from './dto/create-sale-order-in-trip.dto.js';
import { SaleOrdersInTripService } from './sale-orders-in-trip.service.js';

@Controller('sale-orders-in-trip')
@Roles('admin', 'CEO')
export class SaleOrdersInTripController {
  constructor(private readonly orders: SaleOrdersInTripService) {}

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Sale orders in trips fetched successfully',
      ...(await this.orders.list(query)),
    };
  }

  @Get('sale/:id')
  async get(
    @Param('id', new ObjectIdPipe('Invalid sale order ID format')) id: string,
  ) {
    return {
      message: 'Sale order in trip retrieved successfully',
      data: await this.orders.get(id),
    };
  }

  @Post(':tripId')
  async create(
    @Param('tripId', new ObjectIdPipe('Invalid trip ID format'))
    tripId: string,
    @Body() body: CreateSaleOrderInTripDto,
  ) {
    return {
      message: 'Sale order added to trip successfully',
      data: await this.orders.create(tripId, body),
    };
  }
}
