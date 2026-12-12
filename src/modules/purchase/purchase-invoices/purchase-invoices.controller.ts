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
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import type { User } from '../../identity/users/user.entity.js';
import {
  CreatePurchaseInvoiceDto,
  UpdatePurchaseInvoiceDto,
} from './dto/purchase-invoice.dto.js';
import { PurchaseInvoicesService } from './purchase-invoices.service.js';

const purchaseOrderId = new ObjectIdPipe('Invalid purchase order ID format');
const invoiceId = new ObjectIdPipe('Invalid invoice ID format');

@Controller('purchase-invoices')
@Roles('admin', 'CEO')
export class PurchaseInvoicesController {
  constructor(private readonly invoices: PurchaseInvoicesService) {}

  @Post(':purchaseOrderId')
  async create(
    @CurrentUser() user: User,
    @Param('purchaseOrderId', purchaseOrderId) id: string,
    @Body() body: CreatePurchaseInvoiceDto,
  ) {
    return {
      message: 'Invoice created successfully',
      data: await this.invoices.create(id, body.notes, user),
    };
  }

  @Get()
  async list(@CurrentUser() user: User, @Query() query: RawQuery) {
    return {
      message: 'Invoices fetched successfully',
      ...(await this.invoices.list(query, user)),
    };
  }

  @Get(':invoiceId')
  async get(
    @CurrentUser() user: User,
    @Param('invoiceId', invoiceId) id: string,
  ) {
    return {
      message: 'Invoice retrieved successfully',
      data: await this.invoices.get(id, user),
    };
  }

  @Patch(':invoiceId')
  async update(
    @CurrentUser() user: User,
    @Param('invoiceId', invoiceId) id: string,
    @Body() body: UpdatePurchaseInvoiceDto,
  ) {
    return {
      message: 'Invoice updated successfully',
      data: await this.invoices.update(id, body, user),
    };
  }

  @Delete(':invoiceId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentUser() user: User,
    @Param('invoiceId', invoiceId) id: string,
  ): Promise<void> {
    await this.invoices.delete(id, user);
  }
}
