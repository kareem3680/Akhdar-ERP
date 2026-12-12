import { IsIn, IsISO8601 } from 'class-validator';
import { OptionalField } from '../../../common/validation/legacy-validators.js';

export const REPORT_TYPES = [
  'daily',
  'weekly',
  'monthly',
  'yearly',
  'custom',
] as const;

/** The legacy `getStatsValidator`, shared by both routes. */
export class StatsQueryDto {
  @OptionalField()
  @IsISO8601({}, { message: 'Start date must be in valid format' })
  from?: string;

  @OptionalField()
  @IsISO8601({}, { message: 'End date must be in valid format' })
  to?: string;

  @OptionalField()
  @IsIn(REPORT_TYPES, { message: 'Invalid report type' })
  type?: (typeof REPORT_TYPES)[number];
}
