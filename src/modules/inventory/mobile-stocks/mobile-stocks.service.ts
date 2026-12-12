import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { JournalPoster } from '../../accounting/journal-entries/journal-poster.js';
import type { CreateMobileStockDto } from './dto/create-mobile-stock.dto.js';
import type { UpdateMobileStockDto } from './dto/update-mobile-stock.dto.js';
import type { MobileStock } from './mobile-stock.entity.js';
import {
  toMobileStockDetail,
  toMobileStockResponse,
  toMobileStockSummary,
} from './mobile-stock.response.js';
import { MobileStocksRepository } from './mobile-stocks.repository.js';

const notFound = (id: string) =>
  new ApiError(
    `🛑 Mobile stock not found with ID: ${id}`,
    HttpStatus.NOT_FOUND,
  );

const columns = (dto: CreateMobileStockDto | UpdateMobileStockDto) =>
  Object.fromEntries(
    (['representative', 'capacity', 'name', 'year', 'brand'] as const)
      .filter((key) => dto[key] !== undefined)
      .map((key) => [key, dto[key]]),
  ) as Partial<MobileStock>;

@Injectable()
export class MobileStocksService {
  constructor(
    private readonly mobileStocks: MobileStocksRepository,
    private readonly journal: JournalPoster,
  ) {}

  async create(dto: CreateMobileStockDto) {
    const mobileStock = await this.mobileStocks.create(columns(dto));
    const description = `Mobile stock created (${mobileStock.name})`;
    await this.journal.post('mobile-stock-transfer', [
      { account: 'mobile-stock', description, debit: 0, credit: 0 },
      { account: 'inventory-stock', description, debit: 0, credit: 0 },
    ]);
    return toMobileStockResponse(mobileStock);
  }

  async list(query: RawQuery) {
    const page = await this.mobileStocks.page(query);
    const held = await this.mobileStocks.held(page.data.map((item) => item.id));
    return {
      data: pickFields(
        page.data.map((item) =>
          toMobileStockSummary(item, held.get(item.id) ?? []),
        ),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const mobileStock = await this.mobileStocks.findById(id);
    if (!mobileStock) {
      throw new ApiError(
        `🛑 No mobile stock found with ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    const held = await this.mobileStocks.held([id], true);
    return toMobileStockDetail(mobileStock, held.get(id) ?? []);
  }

  async update(id: string, dto: UpdateMobileStockDto) {
    const mobileStock = await this.mobileStocks.findById(id);
    if (!mobileStock) throw notFound(id);
    if (dto.capacity !== undefined) {
      const used = await this.mobileStocks.heldQuantity(id);
      if (dto.capacity < used) {
        throw new ApiError(
          `🛑 Cannot reduce capacity below current usage (${used} units)`,
          HttpStatus.BAD_REQUEST,
        );
      }
    }
    await this.mobileStocks.update(id, columns(dto));
    return toMobileStockResponse(
      (await this.mobileStocks.findById(id)) ?? mobileStock,
    );
  }

  async delete(id: string): Promise<void> {
    if (!(await this.mobileStocks.findById(id))) throw notFound(id);
    if (await this.mobileStocks.holdsStock(id)) {
      throw new ApiError(
        '🛑 Cannot delete mobile stock that contains inventory. Please transfer or clear stock first.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (await this.mobileStocks.inActiveTrip(id)) {
      throw new ApiError(
        '🛑 Cannot delete mobile stock used in active trips',
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.mobileStocks.delete(id);
  }
}
