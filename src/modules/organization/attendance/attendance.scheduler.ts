import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AttendanceRepository } from './attendance.repository.js';
import { AttendanceService, startOfDay } from './attendance.service.js';

/** Legacy attendance jobs, in the server time zone. Both are safe to run on several instances. */
@Injectable()
export class AttendanceScheduler {
  private readonly logger = new Logger(AttendanceScheduler.name);

  constructor(
    private readonly attendances: AttendanceRepository,
    private readonly service: AttendanceService,
  ) {}

  /** Monday to Friday at 09:00: an `absent` record for every active employee. */
  @Cron('0 9 * * 1-5', { name: 'daily-attendance', waitForCompletion: true })
  async createDailyRecords(now = new Date()): Promise<number> {
    try {
      const created = await this.attendances.createDay(startOfDay(now));
      this.logger.log('Daily attendance records created', { created });
      return created;
    } catch (error) {
      this.logger.error('Daily attendance records failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      return 0;
    }
  }

  /** Monday to Friday at 20:00: checks out everyone still checked in today. */
  @Cron('0 20 * * 1-5', { name: 'auto-check-out', waitForCompletion: true })
  async autoCheckOut(now = new Date()): Promise<number> {
    try {
      const open = await this.attendances.openRecords(startOfDay(now));
      let closed = 0;
      for (const record of open) {
        if (await this.service.close(record, now)) closed++;
      }
      this.logger.log('Auto check-out done', { closed });
      return closed;
    } catch (error) {
      this.logger.error('Auto check-out failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      return 0;
    }
  }
}
