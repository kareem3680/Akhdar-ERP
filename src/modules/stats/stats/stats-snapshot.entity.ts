import { Column, Entity, Index } from 'typeorm';
import {
  BaseEntity,
  numericTransformer,
} from '../../../shared/database/base.entity.js';

/** Legacy model `Stats` (collection `stats`). */
@Entity('stats_snapshots')
export class StatsSnapshot extends BaseEntity {
  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  totalRevenue: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  totalExpenses: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  totalProfit: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  totalBank: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  totalReceivable: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  totalPayable: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  totalGrossProfit: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  netProfit: number;

  @Index('idx_stats_snapshots_calculated_at')
  @Column({ type: 'timestamptz', default: () => 'now()' })
  calculatedAt: Date;
}
