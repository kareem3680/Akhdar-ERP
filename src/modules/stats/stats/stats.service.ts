import { Injectable } from '@nestjs/common';
import { User } from '../../identity/users/user.entity.js';
import { Product } from '../../product/products/product.entity.js';
import { SaleInvoice } from '../../sales/sale-invoices/sale-invoice.entity.js';
import { SaleOrder } from '../../sales/sale-orders/sale-order.entity.js';
import type { StatsQueryDto } from './stats-query.dto.js';
import { toStatsSnapshotResponse } from './stats.response.js';
import { StatsRepository } from './stats.repository.js';

/**
 * The production accounts legacy read by id (migrated rows keep their ids, D2): revenue
 * is credited to the first, expenses are debited to the next three, and the bank
 * balance is the last one's amount.
 */
const ACCOUNTS = {
  salesRevenue: '68f7aa37ca9c11d20f73e216',
  purchaseExpenses: '68f7c1cab88c0da2d5579bea',
  shippingExpenses: '6919e94083bdffcbad65cacc',
  salaries: '691dd0dad78aa8ff882ce606',
  bank: '68efb30d10ece820d2f077dc',
} as const;

const DAY = 24 * 60 * 60 * 1000;

/** Legacy `getTimeAgo`. */
export function timeAgo(date: Date, now = new Date()): string {
  const diffMs = now.getTime() - date.getTime();
  const minutes = Math.floor(diffMs / (1000 * 60));
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(diffMs / DAY);
  if (minutes < 60) return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
  if (hours < 24) return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
  return `${days} day${days !== 1 ? 's' : ''} ago`;
}

/** The dashboard figures; each read is also stored as a snapshot for the history. */
@Injectable()
export class StatsService {
  constructor(private readonly stats: StatsRepository) {}

  async current() {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY);
    const sixtyDaysAgo = new Date(now.getTime() - 60 * DAY);

    const lines = await this.stats.lineTotals([
      ACCOUNTS.salesRevenue,
      ACCOUNTS.purchaseExpenses,
      ACCOUNTS.shippingExpenses,
      ACCOUNTS.salaries,
    ]);
    const debit = (id: string) => lines.get(id)?.debit ?? 0;
    const totalRevenue = lines.get(ACCOUNTS.salesRevenue)?.credit ?? 0;
    const totalExpenses =
      debit(ACCOUNTS.purchaseExpenses) +
      debit(ACCOUNTS.shippingExpenses) +
      debit(ACCOUNTS.salaries);
    const totalProfit = totalRevenue - totalExpenses;
    const bank = await this.stats.accountAmount(ACCOUNTS.bank);
    const totalBank = (bank ?? 0) + totalProfit;

    const totalReceivable = await this.stats.unpaidInvoicesTotal();
    // Legacy asked for `unpaid` payrolls, a status payrolls never have (draft, pending,
    // paid, cancelled), so they never counted; the ones not yet paid do now.
    const totalPayable =
      (await this.stats.purchaseRemainingTotal()) +
      (await this.stats.payrollTotal(['draft', 'pending']));

    const totalSaleAmount = await this.stats.saleItemsTotal();
    const saleOrders = await this.stats.saleOrderCount();
    const totalGrossProfit =
      totalSaleAmount - (await this.stats.wholesalePriceTotal());
    const monthlySales = await this.stats.saleItemsTotal({
      from: thirtyDaysAgo,
      to: now,
    });
    const previousMonthlySales = await this.stats.saleItemsTotal({
      from: sixtyDaysAgo,
      to: thirtyDaysAgo,
    });

    const totalUsers = await this.stats.userCount();
    const totalProducts = await this.stats.productCount();
    const users = await this.stats.growth(User, thirtyDaysAgo);
    const products = await this.stats.growth(Product, thirtyDaysAgo);
    const change = (current: number) =>
      (((current - previousMonthlySales) / previousMonthlySales) * 100).toFixed(
        1,
      );

    const activity = async (
      title: string,
      latest: Promise<Date | null>,
      placeholder: string,
    ) => {
      const date = await latest;
      return { title, time: date ? timeAgo(date, now) : placeholder };
    };
    const recentActivities = [
      await activity(
        'New order received',
        this.stats.latest(SaleOrder, 'createdAt'),
        '2 minutes ago',
      ),
      await activity(
        'Product stock updated',
        this.stats.latest(Product, 'updatedAt'),
        '15 minutes ago',
      ),
      await activity(
        'New user registered',
        this.stats.latest(User, 'createdAt'),
        '1 hour ago',
      ),
      await activity(
        'Payment received',
        this.stats.latest(SaleInvoice, 'updatedAt', { paymentStatus: 'paid' }),
        '2 hours ago',
      ),
    ];

    const snapshot = {
      totalRevenue,
      totalExpenses,
      totalProfit,
      totalBank,
      totalReceivable,
      totalPayable,
      totalGrossProfit,
      netProfit: totalProfit,
    };
    await this.stats.save(snapshot);

    // The growth figures and placeholders below are legacy's, kept as the dashboard reads them.
    return {
      ...snapshot,
      totalUsers,
      totalProducts,
      monthlySales,
      revenuePercentage:
        previousMonthlySales > 0 ? change(totalSaleAmount) : '+20.1',
      userPercentage:
        users.older > 0
          ? ((users.recent / users.older) * 100).toFixed(1)
          : '+12.5',
      productPercentage:
        products.older > 0
          ? ((products.recent / products.older) * 100).toFixed(1)
          : '+8.2',
      monthlySalesPercentage:
        previousMonthlySales > 0 ? change(monthlySales) : '-3.4',
      conversionRate:
        totalSaleAmount > 0
          ? ((totalUsers / (totalUsers + 1000)) * 100).toFixed(2)
          : '3.24',
      avgOrderValue:
        saleOrders > 0 ? (totalSaleAmount / saleOrders).toFixed(2) : '142.50',
      activeSessions: 1429,
      recentActivities,
    };
  }

  async history(query: StatsQueryDto) {
    const snapshots =
      query.from && query.to
        ? await this.stats.history(new Date(query.from), new Date(query.to))
        : await this.stats.history();
    return {
      results: snapshots.length,
      data: snapshots.map(toStatsSnapshotResponse),
    };
  }
}
