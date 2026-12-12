import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import type { User } from '../../identity/users/user.entity.js';
import { CreateStockTransferDto } from './dto/create-stock-transfer.dto.js';
import { StockTransfersService } from './stock-transfers.service.js';

const transferId = new ObjectIdPipe('Invalid transfer ID format');

@Controller('stock-transfers')
@Roles('admin', 'CEO')
export class StockTransfersController {
  constructor(private readonly transfers: StockTransfersService) {}

  @Post()
  async create(
    @CurrentUser() user: User,
    @Body() body: CreateStockTransferDto,
  ) {
    return {
      message: 'Stock transfer completed successfully',
      data: await this.transfers.create(body, user),
    };
  }

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Stock transfers fetched successfully',
      ...(await this.transfers.list(query)),
    };
  }

  @Get('document/:transferId')
  async document(@Param('transferId', transferId) id: string) {
    return {
      message: 'Transfer document retrieved successfully',
      data: await this.transfers.document(id),
    };
  }
}
