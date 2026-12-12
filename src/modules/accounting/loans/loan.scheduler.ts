import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { LoanInstallmentsRepository } from '../loan-installments/loan-installments.repository.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The legacy loan cron jobs. Each is a conditional bulk update (or a read), so running
 * on several instances at once changes nothing twice.
 */
@Injectable()
export class LoanScheduler {
  private readonly logger = new Logger(LoanScheduler.name);

  constructor(private readonly installments: LoanInstallmentsRepository) {}

  /** Daily at 00:00: pending installments past due become overdue. */
  @Cron('0 0 * * *', { name: 'overdue-installments', waitForCompletion: true })
  async markOverdueInstallments(now = new Date()): Promise<number> {
    return this.run('Marked overdue installments', () =>
      this.installments.markOverdue(now),
    );
  }

  /** 1st of the month at 00:00: active loans overdue for over 30 days default. */
  @Cron('0 0 1 * *', { name: 'defaulted-loans', waitForCompletion: true })
  async checkDefaultedLoans(now = new Date()): Promise<number> {
    return this.run('Marked loans as defaulted', () =>
      this.installments.markDefaulted(new Date(now.getTime() - 30 * DAY_MS)),
    );
  }

  /**
   * Daily at 09:00: installments due within three days. Legacy only logged them; no
   * notification channel exists yet.
   */
  @Cron('0 9 * * *', { name: 'payment-reminders', waitForCompletion: true })
  async sendPaymentReminders(now = new Date()): Promise<number> {
    return this.run('Payment reminders processed', async () => {
      const due = await this.installments.upcoming(
        now,
        new Date(now.getTime() + 3 * DAY_MS),
      );
      return due.length;
    });
  }

  private async run(
    message: string,
    job: () => Promise<number>,
  ): Promise<number> {
    try {
      const count = await job();
      if (count > 0) this.logger.log(message, { count });
      return count;
    } catch (error) {
      this.logger.error(`${message} failed`, {
        error: error instanceof Error ? error.message : String(error),
      });
      return 0;
    }
  }
}
