import type { StatsSnapshot } from './stats-snapshot.entity.js';

/** Legacy answered the stored documents themselves (D22). */
export const toStatsSnapshotResponse = (snapshot: StatsSnapshot) => ({
  _id: snapshot.id,
  totalRevenue: snapshot.totalRevenue,
  totalExpenses: snapshot.totalExpenses,
  totalProfit: snapshot.totalProfit,
  totalBank: snapshot.totalBank,
  totalReceivable: snapshot.totalReceivable,
  totalPayable: snapshot.totalPayable,
  totalGrossProfit: snapshot.totalGrossProfit,
  netProfit: snapshot.netProfit,
  calculatedAt: snapshot.calculatedAt,
  createdAt: snapshot.createdAt,
  updatedAt: snapshot.updatedAt,
});
