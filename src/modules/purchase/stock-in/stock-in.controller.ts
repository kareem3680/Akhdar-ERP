import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import type { User } from '../../identity/users/user.entity.js';
import { StockInDto } from './stock-in.dto.js';
import { StockInService } from './stock-in.service.js';

const purchaseOrderId = new ObjectIdPipe('Invalid purchase order ID format');

@Controller('stocks/purchase-orders')
@Roles('admin', 'CEO')
export class StockInController {
  constructor(private readonly stockIn: StockInService) {}

  @Post('stock-in/:purchaseOrderId')
  @HttpCode(HttpStatus.OK)
  async receive(
    @CurrentUser() user: User,
    @Param('purchaseOrderId', purchaseOrderId) id: string,
    @Body() body: StockInDto,
  ) {
    return {
      message: 'Stock in completed successfully',
      data: await this.stockIn.stockIn(id, body, user),
    };
  }
}
