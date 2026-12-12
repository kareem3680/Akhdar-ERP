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
import { CreateSaleOrderDto } from './dto/create-sale-order.dto.js';
import { SaleOrderStatusDto } from './dto/sale-order-status.dto.js';
import { UpdateSaleOrderDto } from './dto/update-sale-order.dto.js';
import { SaleOrdersService } from './sale-orders.service.js';

const orderId = new ObjectIdPipe('Invalid Sale Order ID Format');

/** Reads need sign-in only; non-admins see their organizations' orders. */
@Controller('sale-orders')
export class SaleOrdersController {
  constructor(private readonly orders: SaleOrdersService) {}

  @Get('status/draft')
  @Can.Anyone()
  async drafts(@CurrentUser() user: User, @Query() query: RawQuery) {
    return {
      message: 'Draft sale orders fetched successfully',
      ...(await this.orders.list(query, user, 'draft')),
    };
  }

  @Get('status/approved')
  @Can.Anyone()
  async approved(@CurrentUser() user: User, @Query() query: RawQuery) {
    return {
      message: 'Approved sale orders fetched successfully',
      ...(await this.orders.list(query, user, 'approved')),
    };
  }

  @Get('status/delivered')
  @Can.Anyone()
  async delivered(@CurrentUser() user: User, @Query() query: RawQuery) {
    return {
      message: 'Delivered sale orders fetched successfully',
      ...(await this.orders.list(query, user, 'delivered')),
    };
  }

  @Patch('approve/:id')
  @Roles('admin', 'employee')
  async approve(
    @CurrentUser() user: User,
    @Param('id', orderId) id: string,
    @Body() _body: SaleOrderStatusDto,
  ) {
    return {
      message: 'Sale order approved successfully',
      data: await this.orders.changeStatus(id, 'approved', user),
    };
  }

  @Patch('ship/:id')
  @Roles('admin', 'employee')
  async ship(
    @CurrentUser() user: User,
    @Param('id', orderId) id: string,
    @Body() _body: SaleOrderStatusDto,
  ) {
    return {
      message: 'Sale order marked as shipped successfully',
      data: await this.orders.changeStatus(id, 'shipped', user),
    };
  }

  @Patch('deliver/:id')
  @Roles('admin', 'employee')
  async deliver(
    @CurrentUser() user: User,
    @Param('id', orderId) id: string,
    @Body() _body: SaleOrderStatusDto,
  ) {
    return {
      message: 'Sale order marked as delivered successfully',
      data: await this.orders.changeStatus(id, 'delivered', user),
    };
  }

  @Patch('cancel/:id')
  @Roles('admin', 'employee')
  async cancel(
    @CurrentUser() user: User,
    @Param('id', orderId) id: string,
    @Body() _body: SaleOrderStatusDto,
  ) {
    return {
      message: 'Sale order canceled successfully',
      data: await this.orders.changeStatus(id, 'canceled', user),
    };
  }

  @Get()
  @Can.Anyone()
  async list(@CurrentUser() user: User, @Query() query: RawQuery) {
    return {
      message: 'Sale orders fetched successfully',
      ...(await this.orders.list(query, user)),
    };
  }

  @Post()
  @Roles('admin', 'employee')
  async create(@CurrentUser() user: User, @Body() body: CreateSaleOrderDto) {
    return {
      message: 'Sale order created successfully',
      data: await this.orders.create(body, user),
    };
  }

  @Get(':id')
  @Can.Anyone()
  async get(@CurrentUser() user: User, @Param('id', orderId) id: string) {
    return {
      message: 'Sale order retrieved successfully',
      data: await this.orders.get(id, user),
    };
  }

  @Patch(':id')
  @Roles('admin', 'employee')
  async update(
    @CurrentUser() user: User,
    @Param('id', orderId) id: string,
    @Body() body: UpdateSaleOrderDto,
  ) {
    return {
      message: 'Sale order updated successfully',
      data: await this.orders.update(id, body, user),
    };
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentUser() user: User,
    @Param('id', orderId) id: string,
  ): Promise<void> {
    await this.orders.delete(id, user);
  }
}
