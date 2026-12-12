import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  type FieldError,
  LegacyValidationException,
} from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import type { CreateSaleOrderInTripDto } from './dto/create-sale-order-in-trip.dto.js';
import { toSaleOrderInTripResponse } from './sale-order-in-trip.response.js';
import {
  SaleOrdersInTripRepository,
  type TripGood,
} from './sale-orders-in-trip.repository.js';

const fieldError = (path: string, value: unknown, msg: string): FieldError => ({
  type: 'field',
  value,
  msg,
  path,
  location: 'body',
});

/** Sales a representative made on a completed trip, added to the trip's sales. */
@Injectable()
export class SaleOrdersInTripService {
  constructor(private readonly orders: SaleOrdersInTripRepository) {}

  async create(tripId: string, dto: CreateSaleOrderInTripDto) {
    await this.checkReferences(dto);
    if (dto.goods.some((good) => !good.unit || !good.wholesalePrice)) {
      throw new ApiError(
        '🛑 Product data is incomplete',
        HttpStatus.BAD_REQUEST,
      );
    }
    const goods: TripGood[] = dto.goods.map((good) => {
      const base = good.wholesalePrice * good.unit;
      return {
        productId: good.product,
        code: good.code || `PROD-${Date.now()}`,
        unit: good.unit,
        wholesalePrice: good.wholesalePrice,
        discount: good.discount || 0,
        total: base - (good.discount ? (good.discount / 100) * base : 0),
      };
    });
    const order = await this.orders.add(
      tripId,
      {
        customerId: dto.customer,
        orderDate: dto.orderDate ? new Date(dto.orderDate) : new Date(),
        total: goods.reduce((sum, good) => sum + (good.total ?? 0), 0),
      },
      goods,
    );
    if (!order) {
      throw new ApiError('🛑 No completed trip found', HttpStatus.NOT_FOUND);
    }
    return toSaleOrderInTripResponse(order);
  }

  async list(query: RawQuery) {
    const page = await this.orders.page(query);
    return {
      data: pickFields(
        page.data.map((order) => toSaleOrderInTripResponse(order)),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const order = await this.orders.findById(id);
    if (!order) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return toSaleOrderInTripResponse(order, true);
  }

  private async checkReferences(dto: CreateSaleOrderInTripDto) {
    const errors: FieldError[] = [];
    if (!(await this.orders.customerExists(dto.customer))) {
      errors.push(fieldError('customer', dto.customer, 'Customer not found'));
    }
    const products = await this.orders.productIds(
      dto.goods.map((good) => good.product),
    );
    dto.goods.forEach((good, index) => {
      if (!products.has(good.product)) {
        errors.push(
          fieldError(
            `goods[${index}].product`,
            good.product,
            'Product not found',
          ),
        );
      }
    });
    if (errors.length) throw new LegacyValidationException(errors);
  }
}
