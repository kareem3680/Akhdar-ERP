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
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto.js';
import {
  DeliverPurchaseOrderDto,
  PurchaseOrderStatusDto,
} from './dto/purchase-order-status.dto.js';
import { UpdatePurchaseOrderDto } from './dto/update-purchase-order.dto.js';
import { PurchaseOrdersService } from './purchase-orders.service.js';

const orderId = new ObjectIdPipe('Invalid Purchase Order ID Format');

/** Reads need sign-in only; non-admins see their organizations' orders. */
@Controller('purchase-orders')
export class PurchaseOrdersController {
  constructor(private readonly orders: PurchaseOrdersService) {}

  @Get('status/draft')
  @Can.Anyone()
  async drafts(@CurrentUser() user: User, @Query() query: RawQuery) {
    return {
      message: 'Draft purchase orders fetched successfully',
      ...(await this.orders.list(query, user, 'draft')),
    };
  }

  @Get('status/approved')
  @Can.Anyone()
  async approved(@CurrentUser() user: User, @Query() query: RawQuery) {
    return {
      message: 'Approved purchase orders fetched successfully',
      ...(await this.orders.list(query, user, 'approved')),
    };
  }

  @Get('status/delivered')
  @Can.Anyone()
  async delivered(@CurrentUser() user: User, @Query() query: RawQuery) {
    return {
      message: 'Delivered purchase orders fetched successfully',
      ...(await this.orders.list(query, user, 'delivered')),
    };
  }

  @Patch('approve/:id')
  @Roles('admin', 'employee')
  async approve(
    @CurrentUser() user: User,
    @Param('id', orderId) id: string,
    @Body() _body: PurchaseOrderStatusDto,
  ) {
    return {
      message: 'Purchase order approved successfully',
      data: await this.orders.changeStatus(id, 'approved', user),
    };
  }

  @Patch('ship/:id')
  @Roles('admin', 'employee')
  async ship(
    @CurrentUser() user: User,
    @Param('id', orderId) id: string,
    @Body() _body: PurchaseOrderStatusDto,
  ) {
    return {
      message: 'Purchase order marked as shipped successfully',
      data: await this.orders.changeStatus(id, 'shipped', user),
    };
  }

  @Patch('deliver/:id')
  @Roles('admin', 'employee')
  async deliver(
    @CurrentUser() user: User,
    @Param('id', orderId) id: string,
    @Body() body: DeliverPurchaseOrderDto,
  ) {
    return {
      message: 'Purchase order delivery recorded successfully',
      data: await this.orders.deliver(id, body.deliveredQuantities, user),
    };
  }

  @Patch('cancel/:id')
  @Roles('admin', 'employee')
  async cancel(
    @CurrentUser() user: User,
    @Param('id', orderId) id: string,
    @Body() _body: PurchaseOrderStatusDto,
  ) {
    return {
      message: 'Purchase order canceled successfully',
      data: await this.orders.changeStatus(id, 'canceled', user),
    };
  }

  @Get()
  @Can.Anyone()
  async list(@CurrentUser() user: User, @Query() query: RawQuery) {
    return {
      message: 'Purchase orders fetched successfully',
      ...(await this.orders.list(query, user)),
    };
  }

  @Post()
  @Roles('admin', 'employee')
  async create(
    @CurrentUser() user: User,
    @Body() body: CreatePurchaseOrderDto,
  ) {
    return {
      message: 'Purchase order created successfully',
      data: await this.orders.create(body, user),
    };
  }

  @Get(':id')
  @Can.Anyone()
  async get(@CurrentUser() user: User, @Param('id', orderId) id: string) {
    return {
      message: 'Purchase order retrieved successfully',
      data: await this.orders.get(id, user),
    };
  }

  @Patch(':id')
  @Roles('admin', 'employee')
  async update(
    @CurrentUser() user: User,
    @Param('id', orderId) id: string,
    @Body() body: UpdatePurchaseOrderDto,
  ) {
    return {
      message: 'Purchase order updated successfully',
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
