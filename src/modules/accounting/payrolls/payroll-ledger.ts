import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { newObjectId } from '../../../shared/database/object-id.js';
import type { Employee } from '../../organization/employees/employee.entity.js';
import { Payroll } from './payroll.entity.js';

/** Legacy hourly rate basis: 22 working days of 8 hours. */
const HOURS_PER_MONTH = 22 * 8;

/** First day of the date's month, at local midnight (legacy payroll key). */
export const monthStart = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), 1);

/** The payroll writes driven by attendance (legacy `updatePayrollHelper`, `createMonthlyPayrolls`). */
@Injectable()
export class PayrollLedger {
  constructor(private readonly dataSource: DataSource) {}

  /** Opens the employee's payroll for the month if it does not exist yet. */
  async open(
    employee: Pick<Employee, 'id' | 'salary' | 'bonus'>,
    month: Date,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<boolean> {
    const bonus = employee.bonus || 0;
    const result = await manager
      .createQueryBuilder()
      .insert()
      .into(Payroll)
      .values({
        id: newObjectId(),
        employeeId: employee.id,
        date: month,
        salary: employee.salary,
        bonus: { amount: bonus },
        overtime: 0,
        deduction: { amount: 0 },
        total: employee.salary + bonus,
        month: month.getMonth() + 1,
        year: month.getFullYear(),
      })
      .orIgnore()
      .execute();
    return (result.raw as unknown[]).length > 0;
  }

  /**
   * Adds a day's overtime and missing hours, priced at the employee's hourly rate, to the
   * month's payroll (opened first if needed), and recomputes its total.
   */
  async accrue(
    employee: Pick<Employee, 'id' | 'salary' | 'bonus'>,
    day: Date,
    hours: { overtime: number; deduction: number },
    manager: EntityManager,
  ): Promise<void> {
    const month = monthStart(day);
    await this.open(employee, month, manager);
    const rate = employee.salary / HOURS_PER_MONTH;
    await manager
      .createQueryBuilder()
      .update(Payroll)
      .set({
        overtime: () => 'overtime + :overtime',
        deduction: { amount: () => 'deduction_amount + :deduction' },
        bonus: { amount: employee.bonus || 0 },
        total: () =>
          'salary + :bonus + overtime + :overtime - deduction_amount - :deduction',
        month: month.getMonth() + 1,
        year: month.getFullYear(),
      })
      .where('employee_id = :employeeId AND date = :month', {
        employeeId: employee.id,
        month,
      })
      .setParameters({
        overtime: hours.overtime * rate,
        deduction: Math.abs(hours.deduction) * rate,
        bonus: employee.bonus || 0,
      })
      .execute();
  }
}
