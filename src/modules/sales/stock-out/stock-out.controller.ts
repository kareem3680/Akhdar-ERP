import { Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import type { User } from '../../identity/users/user.entity.js';
import { StockOutService } from './stock-out.service.js';

const saleOrderId = new ObjectIdPipe('Invalid sale order ID format');

@Controller('stocks/sale-orders')
@Roles('admin', 'CEO')
export class StockOutController {
  constructor(private readonly stockOut: StockOutService) {}

  @Post('stock-out/:saleOrderId')
  @HttpCode(HttpStatus.OK)
  async deliver(
    @CurrentUser() user: User,
    @Param('saleOrderId', saleOrderId) id: string,
  ) {
    return {
      message: 'Stock out completed successfully',
      data: await this.stockOut.stockOut(id, user),
    };
  }
}
