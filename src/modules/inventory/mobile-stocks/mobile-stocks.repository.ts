import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, MoreThan, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { Trip } from '../../accounting/trips/trip.entity.js';
import { Stock } from '../stocks/stock.entity.js';
import { MobileStock } from './mobile-stock.entity.js';

@Injectable()
export class MobileStocksRepository {
  constructor(
    @InjectRepository(MobileStock)
    private readonly mobileStocks: Repository<MobileStock>,
    @InjectRepository(Stock)
    private readonly stocks: Repository<Stock>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<MobileStock | null> {
    return this.mobileStocks.findOneBy({ id });
  }

  create(values: Partial<MobileStock>): Promise<MobileStock> {
    return this.mobileStocks.save(this.mobileStocks.create(values));
  }

  async update(id: string, changes: Partial<MobileStock>): Promise<void> {
    if (Object.keys(changes).length > 0) {
      await this.mobileStocks.update({ id }, changes);
    }
  }

  /** Stock held (units > 0) by each mobile stock, with its product. */
  async held(
    mobileStockIds: string[],
    withTransactions = false,
  ): Promise<Map<string, Stock[]>> {
    const byMobileStock = new Map<string, Stock[]>(
      mobileStockIds.map((id) => [id, []]),
    );
    if (mobileStockIds.length === 0) return byMobileStock;
    const stocks = await this.stocks.find({
      where: { mobileStockId: In(mobileStockIds), quantity: MoreThan(0) },
      relations: { product: true, transactions: withTransactions },
      order: { product: { name: 'ASC' }, id: 'ASC' },
    });
    for (const stock of stocks) {
      if (stock.mobileStockId)
        byMobileStock.get(stock.mobileStockId)?.push(stock);
    }
    return byMobileStock;
  }

  async heldQuantity(id: string): Promise<number> {
    const row = await this.stocks
      .createQueryBuilder('stock')
      .select('COALESCE(SUM(stock.quantity), 0)', 'total')
      .where('stock.mobileStockId = :id AND stock.quantity > 0', { id })
      .getRawOne<{ total: string }>();
    return Number(row?.total ?? 0);
  }

  holdsStock(id: string): Promise<boolean> {
    return this.stocks.existsBy({ mobileStockId: id, quantity: MoreThan(0) });
  }

  inActiveTrip(id: string): Promise<boolean> {
    return this.dataSource
      .getRepository(Trip)
      .existsBy({ carId: id, status: 'inprogress' });
  }

  /**
   * Deletes the mobile stock with its empty stock rows (legacy left them pointing at
   * nothing). A trip that still references it makes the delete fail (409).
   */
  async delete(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(Stock, { mobileStockId: id, quantity: 0 });
      await manager.delete(MobileStock, { id });
    });
  }

  page(query: RawQuery): Promise<Page<MobileStock>> {
    return findPage(this.mobileStocks, query);
  }
}
