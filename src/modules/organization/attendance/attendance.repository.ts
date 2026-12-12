import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  DataSource,
  type EntityManager,
  In,
  IsNull,
  Not,
  Repository,
} from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { newObjectId } from '../../../shared/database/object-id.js';
import { Employee } from '../employees/employee.entity.js';
import { Attendance } from './attendance.entity.js';

export interface AttendanceFilters {
  from?: Date;
  to?: Date;
  employeeId?: string;
}

@Injectable()
export class AttendanceRepository {
  constructor(
    @InjectRepository(Attendance)
    private readonly attendances: Repository<Attendance>,
    @InjectRepository(Employee)
    private readonly employees: Repository<Employee>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<Attendance | null> {
    return this.attendances.findOneBy({ id });
  }

  /** Active records, with the legacy `date` range and employee filters before the list query. */
  page(query: RawQuery, filters: AttendanceFilters): Promise<Page<Attendance>> {
    return findPage(this.attendances, query, {
      relations: ['employee'],
      scope: (qb, alias) => {
        qb.andWhere(`${alias}.isActive = true`);
        if (filters.from)
          qb.andWhere(`${alias}.date >= :dateFrom`, { dateFrom: filters.from });
        if (filters.to)
          qb.andWhere(`${alias}.date <= :dateTo`, { dateTo: filters.to });
        if (filters.employeeId)
          qb.andWhere(`${alias}.employeeId = :employeeId`, {
            employeeId: filters.employeeId,
          });
      },
    });
  }

  /** Every record dated within the range, newest first, with its employee. */
  between(start: Date, end: Date): Promise<Attendance[]> {
    return this.attendances.find({
      where: { date: Between(start, end) },
      relations: { employee: true },
      order: { createdAt: 'DESC', id: 'ASC' },
    });
  }

  activeEmployees(): Promise<Employee[]> {
    return this.employees.find({
      where: { active: true },
      order: { id: 'ASC' },
    });
  }

  /** Active records of these employees dated within the range, oldest first. */
  activeRecords(
    employeeIds: string[],
    start: Date,
    end: Date,
  ): Promise<Attendance[]> {
    if (employeeIds.length === 0) return Promise.resolve([]);
    return this.attendances.find({
      where: {
        employeeId: In(employeeIds),
        date: Between(start, end),
        isActive: true,
      },
      order: { date: 'ASC', id: 'ASC' },
    });
  }

  /** Records the auto check-out closes: checked in on that day and still open. */
  openRecords(day: Date): Promise<Attendance[]> {
    return this.attendances.find({
      where: {
        date: day,
        status: In(['present', 'late']),
        checkIn: Not(IsNull()),
        checkOut: IsNull(),
      },
    });
  }

  /** Sets the check-in unless another request did first; returns whether it was set. */
  async checkIn(
    id: string,
    at: Date,
    status: Attendance['status'],
  ): Promise<boolean> {
    const result = await this.attendances.update(
      { id, checkIn: IsNull() },
      { checkIn: at, status },
    );
    return (result.affected ?? 0) > 0;
  }

  /**
   * Closes an open record inside the caller's transaction; returns false when it was
   * already closed, so the payroll is accrued once per record.
   */
  async checkOut(
    manager: EntityManager,
    id: string,
    changes: Pick<
      Attendance,
      'checkOut' | 'totalHours' | 'overtime' | 'deduction'
    >,
  ): Promise<boolean> {
    const result = await manager.update(
      Attendance,
      { id, checkIn: Not(IsNull()), checkOut: IsNull() },
      { ...changes, status: 'checked-out' },
    );
    return (result.affected ?? 0) > 0;
  }

  /** An `absent` record for each active employee without one on that day. */
  async createDay(day: Date): Promise<number> {
    const employees = await this.employees.find({
      select: { id: true },
      where: { active: true },
    });
    if (employees.length === 0) return 0;
    const result = await this.attendances
      .createQueryBuilder()
      .insert()
      .values(
        employees.map((employee) => ({
          id: newObjectId(),
          employeeId: employee.id,
          date: day,
          status: 'absent' as const,
        })),
      )
      .orIgnore()
      .execute();
    return (result.raw as unknown[]).length;
  }

  employee(id: string): Promise<Employee | null> {
    return this.employees.findOneBy({ id });
  }

  transaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(work);
  }
}
