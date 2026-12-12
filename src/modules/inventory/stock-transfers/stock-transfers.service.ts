import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { JournalPoster } from '../../accounting/journal-entries/journal-poster.js';
import type { User } from '../../identity/users/user.entity.js';
import type { CreateStockTransferDto } from './dto/create-stock-transfer.dto.js';
import { toStockTransferResponse } from './stock-transfer.response.js';
import {
  StockTransfersRepository,
  type TransferRefusal,
} from './stock-transfers.repository.js';

const refusal = (failure: TransferRefusal, mobile: boolean): ApiError => {
  switch (failure.reason) {
    case 'destination':
      return new ApiError(
        `🛑 Destination ${mobile ? 'mobile stock' : 'inventory'} not found`,
        HttpStatus.NOT_FOUND,
      );
    case 'source':
      return new ApiError(
        '🛑 Source inventory not found',
        HttpStatus.NOT_FOUND,
      );
    case 'missing':
      return new ApiError(
        `🛑 Product not found in source inventory: ${failure.productId}`,
        HttpStatus.NOT_FOUND,
      );
    case 'insufficient':
      return new ApiError(
        `🛑 Insufficient stock for product: ${failure.productId}`,
        HttpStatus.BAD_REQUEST,
      );
    case 'capacity':
      return new ApiError(
        '🛑 Insufficient capacity in destination inventory',
        HttpStatus.BAD_REQUEST,
      );
  }
};

@Injectable()
export class StockTransfersService {
  constructor(
    private readonly transfers: StockTransfersRepository,
    private readonly journal: JournalPoster,
  ) {}

  async create(dto: CreateStockTransferDto, user: User) {
    // As in legacy, naming both destinations is refused like naming none.
    const toId = dto.to && !dto.toMobileStock ? dto.to : null;
    const toMobileStockId =
      !dto.to && dto.toMobileStock ? dto.toMobileStock : null;
    const destinationId = toId ?? toMobileStockId;
    if (!destinationId) {
      throw new ApiError(
        '🛑 Destination must be either inventory or mobile stock',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (dto.from === destinationId) {
      throw new ApiError(
        '🛑 Source and destination cannot be the same',
        HttpStatus.BAD_REQUEST,
      );
    }

    const result = await this.transfers.create({
      fromId: dto.from,
      toId,
      toMobileStockId,
      products: dto.products.map(({ productId, unit }) => ({
        productId,
        unit,
      })),
      shippingCost: dto.shippingCost ?? 0,
      notes: dto.notes ?? null,
      userId: user.id,
    });
    if (!result.ok) throw refusal(result, toMobileStockId !== null);

    const { transfer } = result;
    if (transfer.shippingCost > 0) {
      await this.journal.post('expenses', [
        {
          account: 'shipping',
          description: `Shipping cost for transfer ${transfer.reference}`,
          debit: transfer.shippingCost,
          credit: 0,
        },
        {
          account: 'cash/bank',
          description: `Payment for shipping transfer ${transfer.reference}`,
          debit: 0,
          credit: transfer.shippingCost,
        },
      ]);
    }

    return {
      transfer: toStockTransferResponse(transfer),
      verification: {
        status: 'completed',
        stocksUpdated: dto.products.length * 2,
        destinationId,
        timestamp: new Date(),
      },
    };
  }

  async list(query: RawQuery) {
    const page = await this.transfers.page(query);
    return {
      data: pickFields(
        page.data.map((transfer) => toStockTransferResponse(transfer, true)),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async document(id: string) {
    const transfer = await this.transfers.findDocument(id);
    if (!transfer) {
      throw new ApiError(
        `🛑 No transfer found with ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return toStockTransferResponse(transfer, true, true);
  }
}
