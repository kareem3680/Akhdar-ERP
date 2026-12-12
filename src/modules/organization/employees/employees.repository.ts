import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { monthStart } from '../../accounting/payrolls/payroll-ledger.js';
import { Payroll } from '../../accounting/payrolls/payroll.entity.js';
import { Department } from '../departments/department.entity.js';
import { type EmployeeDocument, Employee } from './employee.entity.js';

@Injectable()
export class EmployeesRepository {
  constructor(
    @InjectRepository(Employee)
    private readonly employees: Repository<Employee>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<Employee | null> {
    return this.employees.findOneBy({ id });
  }

  findWithRelations(id: string): Promise<Employee | null> {
    return this.employees.findOne({
      where: { id },
      relations: { department: true, manager: true },
    });
  }

  page(query: RawQuery): Promise<Page<Employee>> {
    return findPage(this.employees, query, {
      relations: ['department', 'manager'],
      hidden: ['documents'],
    });
  }

  emailTaken(email: string, exceptId?: string): Promise<boolean> {
    return this.employees.existsBy({
      email,
      ...(exceptId ? { id: Not(exceptId) } : {}),
    });
  }

  nationalIdTaken(nationalId: string, exceptId?: string): Promise<boolean> {
    return this.employees.existsBy({
      nationalId,
      ...(exceptId ? { id: Not(exceptId) } : {}),
    });
  }

  departmentExists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(Department).existsBy({ id });
  }

  activeManagerExists(id: string): Promise<boolean> {
    return this.employees.existsBy({ id, active: true });
  }

  /**
   * Inserts the employee and this month's `pending` payroll, keyed by the month's first day
   * like every other payroll write, so attendance accrues into it instead of opening another.
   */
  create(employee: Partial<Employee>, now: Date): Promise<Employee> {
    return this.dataSource.transaction(async (manager) => {
      const created = await manager.save(manager.create(Employee, employee));
      const date = monthStart(now);
      await manager.save(
        manager.create(Payroll, {
          employeeId: created.id,
          date,
          salary: created.salary,
          status: 'pending',
          total: created.salary,
          month: date.getMonth() + 1,
          year: date.getFullYear(),
        }),
      );
      return manager.findOneByOrFail(Employee, { id: created.id });
    });
  }

  /** Updates the employee; a new salary also goes to its unpaid payrolls (totals recomputed). */
  async update(id: string, changes: Partial<Employee>): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      if (Object.keys(changes).length > 0) {
        await manager.update(Employee, { id }, changes);
      }
      if (changes.salary !== undefined) {
        await manager
          .createQueryBuilder()
          .update(Payroll)
          .set({
            salary: changes.salary,
            total: () => ':salary + bonus_amount + overtime - deduction_amount',
          })
          .where("employee_id = :id AND status <> 'paid'", { id })
          .setParameter('salary', changes.salary)
          .execute();
      }
    });
  }

  /** Legacy soft delete: inactive, `deletedAt`, unpaid payrolls cancelled. */
  async deactivate(id: string, at: Date): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        Employee,
        { id },
        { active: false, deletedAt: at, avatar: null },
      );
      await manager.update(
        Payroll,
        { employeeId: id, status: Not('paid') },
        { status: 'cancelled' },
      );
    });
  }

  /** Reactivates the employee and its cancelled payrolls. */
  async activate(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.update(Employee, { id }, { active: true, deletedAt: null });
      await manager.update(
        Payroll,
        { employeeId: id, status: 'cancelled' },
        { status: 'pending' },
      );
    });
  }

  /** Appends documents in one statement, so concurrent uploads do not overwrite each other. */
  async addDocuments(id: string, documents: EmployeeDocument[]): Promise<void> {
    await this.employees
      .createQueryBuilder()
      .update()
      .set({ documents: () => 'documents || :documents::jsonb' })
      .where('id = :id', { id })
      .setParameter('documents', JSON.stringify(documents))
      .execute();
  }

  async removeDocument(id: string, fileId: string): Promise<void> {
    await this.employees
      .createQueryBuilder()
      .update()
      .set({
        documents: () =>
          `(SELECT COALESCE(jsonb_agg(document), '[]'::jsonb)
            FROM jsonb_array_elements(documents) AS document
            WHERE document->>'fileId' <> :fileId)`,
      })
      .where('id = :id', { id })
      .setParameter('fileId', fileId)
      .execute();
  }
}
