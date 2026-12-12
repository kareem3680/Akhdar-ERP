import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { LegacyValidationException } from '../../../common/exceptions/legacy-validation.exception.js';
import { type RawQuery } from '../../../common/query/list-query.js';
import { compact } from '../../../common/utils/compact.js';
import { isObjectId } from '../../../shared/database/object-id.js';
import { PayrollLedger } from '../../accounting/payrolls/payroll-ledger.js';
import type { Employee } from '../employees/employee.entity.js';
import type { Attendance } from './attendance.entity.js';
import { AttendanceRepository } from './attendance.repository.js';
import { toAttendanceResponse } from './attendance.response.js';

const HOUR_MS = 60 * 60 * 1000;
const MINIMUM_HOURS = 4;

/** Local midnight of the date: legacy attendance dates use the server time zone. */
export const startOfDay = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

const endOfDay = (date: Date): Date =>
  new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    999,
  );

const text = (value: unknown): string | undefined => {
  const single = Array.isArray(value) ? value[value.length - 1] : value;
  return typeof single === 'string' && single !== '' ? single : undefined;
};

/** Paid hours of the employee's shift (legacy default 9:00–17:00). */
const shiftHours = (employee: Employee): number =>
  (employee.shift?.end?.getHours() || 17) -
  (employee.shift?.start?.getHours() || 9);

const recordError = (id: string, msg: string) =>
  LegacyValidationException.single('attendanceId', msg, id, 'params');

@Injectable()
export class AttendanceService {
  constructor(
    private readonly attendances: AttendanceRepository,
    private readonly payroll: PayrollLedger,
  ) {}

  async list(query: RawQuery) {
    const employeeId = text(query.employee);
    if (employeeId !== undefined && !isObjectId(employeeId)) {
      throw LegacyValidationException.single(
        'employee',
        'Invalid employee ID format',
        employeeId,
        'query',
      );
    }
    const from = this.date(query, 'from');
    const to = this.date(query, 'to');
    const page = await this.attendances.page(query, {
      from,
      to,
      employeeId: employeeId?.toLowerCase(),
    });
    return {
      results: page.results,
      data: page.data.map(toAttendanceResponse),
      paginationResult: page.paginationResult,
    };
  }

  async today(now = new Date()) {
    const day = startOfDay(now);
    const records = await this.attendances.between(day, day);
    return { results: records.length, data: records.map(toAttendanceResponse) };
  }

  /** A day of the current month (legacy: day 31 of a shorter month rolls into the next). */
  async byDay(day: number, now = new Date()) {
    const target = new Date(now.getFullYear(), now.getMonth(), day);
    const records = await this.attendances.between(
      startOfDay(target),
      endOfDay(target),
    );
    return { results: records.length, data: records.map(toAttendanceResponse) };
  }

  /** `month` is 0-based, as in legacy; defaults to the current month and year. */
  async monthly(query: RawQuery, now = new Date()) {
    const month = this.integer(query, 'month') ?? now.getMonth();
    const year = this.integer(query, 'year') ?? now.getFullYear();
    const start = new Date(year, month, 1);
    const end = new Date(year, month + 1, 0);

    const employees = await this.attendances.activeEmployees();
    const records = await this.attendances.activeRecords(
      employees.map((employee) => employee.id),
      start,
      end,
    );
    const byEmployee = new Map<string, Attendance[]>();
    for (const record of records) {
      const list = byEmployee.get(record.employeeId) ?? [];
      list.push(record);
      byEmployee.set(record.employeeId, list);
    }

    const data = employees.map((employee) => {
      const own = byEmployee.get(employee.id) ?? [];
      const count = (...statuses: Attendance['status'][]) =>
        own.filter((record) => statuses.includes(record.status)).length;
      const presentDays = count('present', 'checked-out');
      const absentDays = count('absent');
      const leaveDays = count('leave');
      const totalDays = presentDays + absentDays + leaveDays;
      const sum = (pick: (record: Attendance) => number) =>
        own.reduce((total, record) => total + pick(record), 0);
      return {
        employee: {
          id: employee.id,
          name: employee.name,
          jobTitle: employee.jobTitle,
          department: employee.departmentId,
        },
        statistics: {
          presentDays,
          absentDays,
          leaveDays,
          totalHours: sum((record) => record.totalHours).toFixed(2),
          totalOvertime: sum((record) => record.overtime).toFixed(2),
          attendanceRate: (totalDays === 0
            ? 0
            : (presentDays / totalDays) * 100
          ).toFixed(2),
        },
        attendances: own.map((record) =>
          compact({
            date: record.date,
            status: record.status,
            checkIn: record.checkIn,
            checkOut: record.checkOut,
            hours: record.totalHours,
            overtime: record.overtime,
          }),
        ),
      };
    });

    return { month: month + 1, year, results: data.length, data };
  }

  async checkIn(id: string, now = new Date()) {
    const record = await this.attendances.findById(id);
    if (!record) throw recordError(id, 'Attendance record not found');
    if (record.checkIn) throw recordError(id, 'Employee already checked in');
    if (now.getHours() < 6) {
      throw new ApiError(
        'Check-in time must be between 6 AM and 11 PM',
        HttpStatus.BAD_REQUEST,
      );
    }
    const status = now.getHours() > 11 ? 'late' : 'present';
    if (!(await this.attendances.checkIn(id, now, status))) {
      throw recordError(id, 'Employee already checked in');
    }
    return toAttendanceResponse(
      (await this.attendances.findById(id)) ?? record,
    );
  }

  async checkOut(id: string, now = new Date()) {
    const record = await this.attendances.findById(id);
    if (!record) throw recordError(id, 'Attendance record not found');
    if (!record.checkIn) {
      throw recordError(id, 'Employee must check in before checking out');
    }
    if (record.checkOut) throw recordError(id, 'Employee already checked out');
    if ((now.getTime() - record.checkIn.getTime()) / HOUR_MS < MINIMUM_HOURS) {
      throw new ApiError(
        'Minimum 4 hours required before check-out',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!(await this.close(record, now))) {
      throw recordError(id, 'Employee already checked out');
    }
    return toAttendanceResponse(
      (await this.attendances.findById(id)) ?? record,
    );
  }

  /**
   * Checks the record out at `now`, prices the day's overtime or missing hours into the
   * month's payroll, in one transaction. False when the record was already closed.
   */
  async close(record: Attendance, now: Date): Promise<boolean> {
    if (!record.checkIn) return false;
    const employee = await this.attendances.employee(record.employeeId);
    if (!employee) return false;
    const totalHours = (now.getTime() - record.checkIn.getTime()) / HOUR_MS;
    const fixedHours = shiftHours(employee);
    const overtime = totalHours > fixedHours ? totalHours - fixedHours : 0;
    const deduction = totalHours < fixedHours ? fixedHours - totalHours : 0;
    return this.attendances.transaction(async (manager) => {
      const closed = await this.attendances.checkOut(manager, record.id, {
        checkOut: now,
        totalHours,
        overtime,
        deduction,
      });
      if (closed) {
        await this.payroll.accrue(
          employee,
          record.date,
          { overtime, deduction },
          manager,
        );
      }
      return closed;
    });
  }

  private date(query: RawQuery, key: string): Date | undefined {
    const raw = text(query[key]);
    if (raw === undefined) return undefined;
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) {
      throw LegacyValidationException.single(
        key,
        `Invalid ${key} date`,
        raw,
        'query',
      );
    }
    return date;
  }

  private integer(query: RawQuery, key: string): number | undefined {
    const raw = text(query[key]);
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isInteger(value)) {
      throw LegacyValidationException.single(
        key,
        `Invalid ${key}`,
        raw,
        'query',
      );
    }
    return value;
  }
}
