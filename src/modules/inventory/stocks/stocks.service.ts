import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { LegacyValidationException } from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import type { CreateStockDto } from './dto/create-stock.dto.js';
import type { UpdateStockDto } from './dto/update-stock.dto.js';
import { toStockResponse } from './stock.response.js';
import { type StockWrite, StocksRepository } from './stocks.repository.js';

const ALREADY_IN_INVENTORY =
  '🛑 Stock already exists for this product in inventory';

const inventoryNotFound = (id: string) =>
  new ApiError(`🛑 No inventory found with ID: ${id}`, HttpStatus.NOT_FOUND);
const stockNotFound = (id: string) =>
  new ApiError(`🛑 No stock found with ID: ${id}`, HttpStatus.NOT_FOUND);

@Injectable()
export class StocksService {
  constructor(private readonly stocks: StocksRepository) {}

  async create(inventoryId: string, dto: CreateStockDto) {
    if (!(await this.stocks.inventoryExists(inventoryId))) {
      throw inventoryNotFound(inventoryId);
    }
    const productId = dto.productId.toLowerCase();
    if (await this.stocks.existsIn(inventoryId, productId)) {
      throw new ApiError(ALREADY_IN_INVENTORY, HttpStatus.BAD_REQUEST);
    }
    if (!(await this.stocks.productExists(productId))) {
      throw LegacyValidationException.single(
        'productId',
        'Product not found',
        dto.productId,
        'body',
      );
    }
    try {
      const result = await this.stocks.create(inventoryId, {
        productId,
        quantity: dto.quantity,
        minQuantity: dto.minQuantity,
        maxQuantity: dto.maxQuantity,
      });
      return toStockResponse(this.written(result, inventoryId));
    } catch (error) {
      throw isUniqueViolation(error)
        ? new ApiError(ALREADY_IN_INVENTORY, HttpStatus.BAD_REQUEST)
        : error;
    }
  }

  async get(id: string) {
    const stock = await this.stocks.findWithReferences(id);
    if (!stock) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return toStockResponse(stock, true);
  }

  async list(inventoryId: string, query: RawQuery) {
    if (!(await this.stocks.inventoryExists(inventoryId))) {
      throw inventoryNotFound(inventoryId);
    }
    const page = await this.stocks.page(inventoryId, query);
    return {
      data: pickFields(
        page.data.map((stock) => toStockResponse(stock)),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async update(id: string, dto: UpdateStockDto) {
    const result = await this.stocks.update(id, {
      ...(dto.quantity !== undefined ? { quantity: dto.quantity } : {}),
      ...(dto.minQuantity !== undefined
        ? { minQuantity: dto.minQuantity }
        : {}),
      ...(dto.maxQuantity !== undefined
        ? { maxQuantity: dto.maxQuantity }
        : {}),
    });
    return toStockResponse(this.written(result, id));
  }

  async delete(id: string): Promise<void> {
    if (!(await this.stocks.delete(id))) throw stockNotFound(id);
  }

  private written(result: StockWrite, id: string) {
    if (result.ok) return result.stock;
    if (result.reason === 'capacity') {
      throw new ApiError(
        `🛑 Insufficient capacity. Available: ${result.available}`,
        HttpStatus.BAD_REQUEST,
      );
    }
    throw result.reason === 'inventory'
      ? inventoryNotFound(id)
      : stockNotFound(id);
  }
}
