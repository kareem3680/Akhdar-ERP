import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { Trip } from '../../accounting/trips/trip.entity.js';
import { Customer } from '../../customer/customers/customer.entity.js';
import { Product } from '../../product/products/product.entity.js';
import { SaleOrderInTripGood } from './sale-order-in-trip-good.entity.js';
import { SaleOrderInTrip } from './sale-order-in-trip.entity.js';

export type TripGood = Pick<
  SaleOrderInTripGood,
  'productId' | 'code' | 'unit' | 'wholesalePrice' | 'discount' | 'total'
>;

const RELATIONS = { customer: true, goods: { product: true } } as const;

@Injectable()
export class SaleOrdersInTripRepository {
  constructor(
    @InjectRepository(SaleOrderInTrip)
    private readonly orders: Repository<SaleOrderInTrip>,
    private readonly dataSource: DataSource,
  ) {}

  customerExists(id: string): Promise<boolean> {
    return this.dataSource
      .getRepository(Customer)
      .existsBy({ id, isDeleted: false });
  }

  async productIds(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const products = await this.dataSource
      .getRepository(Product)
      .findBy({ id: In(ids) });
    return new Set(products.map(({ id }) => id));
  }

  /**
   * Records the order and adds its total to the completed trip's sales, with the trip
   * locked; null when the trip is not a completed one. The order number is random, as
   * legacy drew it.
   */
  add(
    tripId: string,
    values: Pick<SaleOrderInTrip, 'customerId' | 'orderDate' | 'total'>,
    goods: TripGood[],
  ): Promise<SaleOrderInTrip | null> {
    return this.dataSource.transaction(async (manager) => {
      const trip = await manager.findOne(Trip, {
        where: { id: tripId, status: 'completed' },
        lock: { mode: 'pessimistic_write' },
      });
      if (!trip) return null;
      await manager.update(
        Trip,
        { id: tripId },
        { sales: (trip.sales ?? 0) + (values.total ?? 0) },
      );
      return manager.save(
        manager.create(SaleOrderInTrip, {
          ...values,
          orderNumber: randomInt(0, 99_999),
          goods: goods.map((good, position) =>
            manager.create(SaleOrderInTripGood, { ...good, position }),
          ),
        }),
      );
    });
  }

  findById(id: string): Promise<SaleOrderInTrip | null> {
    return this.orders.findOne({ where: { id }, relations: RELATIONS });
  }

  page(query: RawQuery): Promise<Page<SaleOrderInTrip>> {
    return findPage(this.orders, query, {
      relations: ['customer', 'goods', 'goods.product'],
    });
  }
}
