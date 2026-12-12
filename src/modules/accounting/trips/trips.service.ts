import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  type FieldError,
  LegacyValidationException,
} from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import type {
  CreateTripDto,
  TripProductDto,
  UpdateTripDto,
  UpdateTripProductDto,
} from './trip.dto.js';
import { toTripResponse } from './trip.response.js';
import type { Trip } from './trip.entity.js';
import {
  type TripLine,
  TripsRepository,
  type TripValues,
} from './trips.repository.js';

const fieldError = (path: string, value: unknown, msg: string): FieldError => ({
  type: 'field',
  value,
  msg,
  path,
  location: 'body',
});

const toLine = (dto: TripProductDto | UpdateTripProductDto): TripLine => ({
  productId: dto.product,
  quantity: dto.quantity,
  price: dto.price,
  total: dto.quantity * dto.price,
  notes: dto.notes ?? null,
  status: dto.status ?? 'pending',
  returnedQuantity: 'returnedQuantity' in dto ? (dto.returnedQuantity ?? 0) : 0,
});

const totalOf = (lines: TripLine[]) =>
  lines.reduce((sum, line) => sum + line.total, 0);

/** A representative's trip in a car (mobile stock), with the products it carries. */
@Injectable()
export class TripsService {
  constructor(private readonly trips: TripsRepository) {}

  async create(dto: CreateTripDto) {
    await this.checkReferences(dto);
    const lines = (dto.products ?? []).map(toLine);
    const trip = await this.trips.create(
      {
        representativeId: dto.representative,
        carId: dto.car,
        driver: dto.driver,
        location: dto.location,
        date: dto.date ? new Date(dto.date) : null,
        totalProductsValue: totalOf(lines),
        loadedAt: lines.length > 0 ? new Date() : null,
      },
      lines,
    );
    return toTripResponse(trip);
  }

  async list(query: RawQuery) {
    const page = await this.trips.page(query);
    const stock = await this.trips.carStock([
      ...new Set(page.data.map((trip) => trip.carId)),
    ]);
    return {
      data: pickFields(
        page.data.map((trip) =>
          toTripResponse(trip, 'list', stock.get(trip.carId)),
        ),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const trip = await this.trips.findById(id, true);
    if (!trip) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    const stock = await this.trips.carStock([trip.carId]);
    return toTripResponse(trip, 'detail', stock.get(trip.carId));
  }

  async update(id: string, dto: UpdateTripDto) {
    await this.checkReferences(dto);
    const lines = dto.products?.map(toLine);
    const changes: TripValues = {
      representativeId: dto.representative,
      carId: dto.car,
      driver: dto.driver,
      location: dto.location,
      date: dto.date === undefined ? undefined : new Date(dto.date),
      expenseses: dto.expenseses,
      sales: dto.sales,
      status: dto.status,
      totalProductsValue: lines ? totalOf(lines) : undefined,
    };
    const defined = Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== undefined),
    ) as TripValues;
    if (!(await this.trips.update(id, defined, lines))) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return toTripResponse(await this.found(id));
  }

  async delete(id: string): Promise<void> {
    if (!(await this.trips.delete(id))) throw this.notFound(id);
  }

  async complete(id: string, expenseses?: number) {
    const completed = await this.trips.complete(id, expenseses);
    if (completed === null) throw this.notFound(id);
    if (!completed) {
      throw new ApiError(
        '🛑 Trip is already completed',
        HttpStatus.BAD_REQUEST,
      );
    }
    return toTripResponse(await this.found(id));
  }

  private async found(id: string): Promise<Trip> {
    const trip = await this.trips.findById(id);
    if (!trip) throw this.notFound(id);
    return trip;
  }

  private notFound(id: string) {
    return new ApiError(
      `🛑 No trip found with ID: ${id}`,
      HttpStatus.NOT_FOUND,
    );
  }

  private async checkReferences(
    dto: Pick<UpdateTripDto, 'representative' | 'car' | 'products'>,
  ) {
    const errors: FieldError[] = [];
    if (
      dto.representative !== undefined &&
      !(await this.trips.representativeExists(dto.representative))
    ) {
      errors.push(
        fieldError(
          'representative',
          dto.representative,
          'Representative not found',
        ),
      );
    }
    if (dto.car !== undefined && !(await this.trips.carExists(dto.car))) {
      errors.push(fieldError('car', dto.car, 'Mobile stock not found'));
    }
    const products = await this.trips.productIds(
      (dto.products ?? []).map((line) => line.product),
    );
    dto.products?.forEach((line, index) => {
      if (!products.has(line.product)) {
        errors.push(
          fieldError(
            `products[${index}].product`,
            line.product,
            'Product not found',
          ),
        );
      }
    });
    if (errors.length) throw new LegacyValidationException(errors);
  }
}
