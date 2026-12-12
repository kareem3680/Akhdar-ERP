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
import { CreateStockDto } from './dto/create-stock.dto.js';
import { UpdateStockDto } from './dto/update-stock.dto.js';
import { StocksService } from './stocks.service.js';

const inventoryId = new ObjectIdPipe('Invalid inventory ID format');
const stockId = new ObjectIdPipe('Invalid stock ID format');

@Controller('stocks')
@Roles('admin', 'CEO')
export class StocksController {
  constructor(private readonly stocks: StocksService) {}

  @Post(':inventoryId')
  async create(
    @Param('inventoryId', inventoryId) inventory: string,
    @Body() body: CreateStockDto,
  ) {
    return {
      message: 'Stock added successfully',
      data: await this.stocks.create(inventory, body),
    };
  }

  @Get('stocks/:inventoryId')
  async list(
    @Param('inventoryId', inventoryId) inventory: string,
    @Query() query: RawQuery,
  ) {
    return {
      message: 'Inventory stocks fetched successfully',
      ...(await this.stocks.list(inventory, query)),
    };
  }

  /** Legacy validated `:inventoryId` but read the stock by its id alone. */
  @Get(':inventoryId/stocks/:stockId')
  async get(
    @Param('inventoryId', inventoryId) _inventory: string,
    @Param('stockId', stockId) id: string,
  ) {
    return {
      message: 'Stock retrieved successfully',
      data: await this.stocks.get(id),
    };
  }

  @Patch(':stockId')
  async update(
    @Param('stockId', stockId) id: string,
    @Body() body: UpdateStockDto,
  ) {
    return {
      message: 'Stock updated successfully',
      data: await this.stocks.update(id, body),
    };
  }

  @Delete(':stockId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('stockId', stockId) id: string): Promise<void> {
    await this.stocks.delete(id);
  }
}
