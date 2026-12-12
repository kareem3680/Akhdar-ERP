import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, MoreThan, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { MobileStock } from '../../inventory/mobile-stocks/mobile-stock.entity.js';
import { Stock } from '../../inventory/stocks/stock.entity.js';
import { Representative } from '../../organization/representatives/representative.entity.js';
import { Product } from '../../product/products/product.entity.js';
import { TripProduct } from './trip-product.entity.js';
import { Trip } from './trip.entity.js';

export type TripLine = Pick<
  TripProduct,
  | 'productId'
  | 'quantity'
  | 'price'
  | 'total'
  | 'notes'
  | 'status'
  | 'returnedQuantity'
>;

export type TripValues = Partial<
  Pick<
    Trip,
    | 'representativeId'
    | 'carId'
    | 'driver'
    | 'location'
    | 'date'
    | 'expenseses'
    | 'sales'
    | 'status'
    | 'totalProductsValue'
    | 'loadedAt'
  >
>;

const READ_RELATIONS = {
  representative: true,
  car: true,
  products: { product: true },
} as const;

@Injectable()
export class TripsRepository {
  constructor(
    @InjectRepository(Trip)
    private readonly trips: Repository<Trip>,
    private readonly dataSource: DataSource,
  ) {}

  representativeExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(Representative).existsBy({ id });
  }

  carExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(MobileStock).existsBy({ id });
  }

  async productIds(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const products = await this.dataSource
      .getRepository(Product)
      .findBy({ id: In(ids) });
    return new Set(products.map(({ id }) => id));
  }

  /** The trip with its products; `read` adds the representative, car and products' details. */
  findById(id: string, read = false): Promise<Trip | null> {
    return this.trips.findOne({
      where: { id },
      relations: read ? READ_RELATIONS : { products: true },
    });
  }

  /** The trip number is random below 99999, as legacy drew it. */
  async create(values: TripValues, lines: TripLine[]): Promise<Trip> {
    const trip = await this.trips.save(
      this.trips.create({
        ...values,
        tripNumber: randomInt(0, 99_999),
        products: lines.map((line, position) =>
          this.dataSource
            .getRepository(TripProduct)
            .create({ ...line, position }),
        ),
      }),
    );
    return (await this.findById(trip.id)) ?? trip;
  }

  /** Applies the changes, replacing the products when given; false when there is no trip. */
  update(
    id: string,
    changes: TripValues,
    lines: TripLine[] | undefined,
  ): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const trip = await manager.findOne(Trip, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!trip) return false;
      if (lines) {
        await manager.delete(TripProduct, { tripId: id });
        await manager.save(
          lines.map((line, position) =>
            manager.create(TripProduct, { ...line, tripId: id, position }),
          ),
        );
      }
      // The products alone may change: the update still touches updatedAt.
      await manager.update(Trip, { id }, { ...changes, updatedAt: new Date() });
      return true;
    });
  }

  /**
   * Completes a trip not yet completed: pending and loaded products become sold.
   * Null when there is no trip, false when it is already completed.
   */
  complete(id: string, expenseses?: number): Promise<boolean | null> {
    return this.dataSource.transaction(async (manager) => {
      const trip = await manager.findOne(Trip, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!trip) return null;
      if (trip.status === 'completed') return false;
      await manager.update(
        Trip,
        { id },
        {
          status: 'completed',
          completedAt: new Date(),
          ...(expenseses === undefined ? {} : { expenseses }),
        },
      );
      await manager.update(
        TripProduct,
        { tripId: id, status: In(['pending', 'loaded']) },
        { status: 'sold' },
      );
      return true;
    });
  }

  /** Deletes the trip with its products; false when there is none. */
  async delete(id: string): Promise<boolean> {
    const result = await this.trips.delete({ id });
    return (result.affected ?? 0) > 0;
  }

  /** What each car holds (units > 0), with the product and movements, by product name. */
  async carStock(carIds: string[]): Promise<Map<string, Stock[]>> {
    const byCar = new Map<string, Stock[]>(carIds.map((id) => [id, []]));
    if (carIds.length === 0) return byCar;
    const stocks = await this.dataSource.getRepository(Stock).find({
      where: { mobileStockId: In(carIds), quantity: MoreThan(0) },
      relations: { product: true, transactions: true },
      order: { product: { name: 'ASC' }, id: 'ASC' },
    });
    for (const stock of stocks) {
      if (stock.mobileStockId) byCar.get(stock.mobileStockId)?.push(stock);
    }
    return byCar;
  }

  page(query: RawQuery): Promise<Page<Trip>> {
    return findPage(this.trips, query, {
      relations: ['representative', 'car', 'products', 'products.product'],
    });
  }
}
