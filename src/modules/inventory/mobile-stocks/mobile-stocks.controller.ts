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
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import { CreateMobileStockDto } from './dto/create-mobile-stock.dto.js';
import { UpdateMobileStockDto } from './dto/update-mobile-stock.dto.js';
import { MobileStocksService } from './mobile-stocks.service.js';

const mobileStockId = new ObjectIdPipe('Invalid mobile stock ID format');

@Controller('mobile-stocks')
@Roles('admin', 'CEO')
export class MobileStocksController {
  constructor(private readonly mobileStocks: MobileStocksService) {}

  @Post()
  async create(@Body() body: CreateMobileStockDto) {
    return {
      message: 'Mobile stock created successfully',
      data: await this.mobileStocks.create(body),
    };
  }

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Mobile stocks fetched successfully',
      ...(await this.mobileStocks.list(query)),
    };
  }

  @Get(':id')
  async get(@Param('id', mobileStockId) id: string) {
    return {
      message: 'Mobile stock retrieved successfully',
      data: await this.mobileStocks.get(id),
    };
  }

  @Patch(':id')
  async update(
    @Param('id', mobileStockId) id: string,
    @Body() body: UpdateMobileStockDto,
  ) {
    return {
      message: 'Mobile stock updated successfully',
      data: await this.mobileStocks.update(id, body),
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id', mobileStockId) id: string): Promise<void> {
    await this.mobileStocks.delete(id);
  }
}
