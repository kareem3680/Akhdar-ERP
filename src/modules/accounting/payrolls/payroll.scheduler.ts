import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Employee } from '../../organization/employees/employee.entity.js';
import { monthStart, PayrollLedger } from './payroll-ledger.js';

@Injectable()
export class PayrollScheduler {
  private readonly logger = new Logger(PayrollScheduler.name);

  constructor(
    private readonly ledger: PayrollLedger,
    @InjectRepository(Employee)
    private readonly employees: Repository<Employee>,
  ) {}

  /** 1st of the month at 00:00: opens this month's payroll for every active employee. */
  @Cron('0 0 1 * *', { name: 'monthly-payrolls', waitForCompletion: true })
  async openMonthlyPayrolls(now = new Date()): Promise<number> {
    try {
      const employees = await this.employees.find({
        select: { id: true, salary: true, bonus: true },
        where: { active: true },
      });
      const month = monthStart(now);
      let created = 0;
      for (const employee of employees) {
        if (await this.ledger.open(employee, month)) created++;
      }
      this.logger.log('Monthly payrolls opened', {
        employees: employees.length,
        created,
      });
      return created;
    } catch (error) {
      this.logger.error('Monthly payrolls failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      return 0;
    }
  }
}
