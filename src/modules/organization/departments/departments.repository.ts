import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { Employee } from '../employees/employee.entity.js';
import { Department } from './department.entity.js';

/** Active employees and their salaries in one department (legacy `calculateDepartmentStats`). */
export interface DepartmentStats {
  employeeCount: number;
  totalSalary: number;
  avgSalary: number;
  minSalary: number;
  maxSalary: number;
}

const NO_EMPLOYEES: DepartmentStats = {
  employeeCount: 0,
  totalSalary: 0,
  avgSalary: 0,
  minSalary: 0,
  maxSalary: 0,
};

@Injectable()
export class DepartmentsRepository {
  constructor(
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    @InjectRepository(Employee)
    private readonly employees: Repository<Employee>,
  ) {}

  findById(id: string): Promise<Department | null> {
    return this.departments.findOneBy({ id });
  }

  /** Names are stored lowercase (legacy schema) and compared case-insensitively. */
  nameTaken(name: string, exceptId?: string): Promise<boolean> {
    return this.departments.existsBy({
      name: name.toLowerCase(),
      ...(exceptId ? { id: Not(exceptId) } : {}),
    });
  }

  codeTaken(code: string, exceptId?: string): Promise<boolean> {
    return this.departments.existsBy({
      code,
      ...(exceptId ? { id: Not(exceptId) } : {}),
    });
  }

  employeeExists(id: string): Promise<boolean> {
    return this.employees.existsBy({ id });
  }

  create(department: Partial<Department>): Promise<Department> {
    return this.departments.save(this.departments.create(department));
  }

  async update(id: string, changes: Partial<Department>): Promise<void> {
    await this.departments.update({ id }, changes);
  }

  async delete(id: string): Promise<void> {
    await this.departments.delete({ id });
  }

  countActiveEmployees(departmentId: string): Promise<number> {
    return this.employees.countBy({ departmentId, active: true });
  }

  /** The first active employees of a department, oldest first. */
  activeEmployees(departmentId: string, limit: number): Promise<Employee[]> {
    return this.employees.find({
      select: {
        id: true,
        name: true,
        email: true,
        employeeId: true,
        jobTitle: true,
        employmentDate: true,
        birthDate: true,
      },
      where: { departmentId, active: true },
      order: { id: 'ASC' },
      take: limit,
    });
  }

  async stats(departmentIds: string[]): Promise<Map<string, DepartmentStats>> {
    const result = new Map<string, DepartmentStats>(
      departmentIds.map((id) => [id, { ...NO_EMPLOYEES }]),
    );
    if (departmentIds.length === 0) return result;
    const rows = await this.employees
      .createQueryBuilder('employee')
      .select('employee.departmentId', 'departmentId')
      .addSelect('COUNT(*)::int', 'employeeCount')
      .addSelect('SUM(employee.salary)::float8', 'totalSalary')
      .addSelect('AVG(employee.salary)::float8', 'avgSalary')
      .addSelect('MIN(employee.salary)::float8', 'minSalary')
      .addSelect('MAX(employee.salary)::float8', 'maxSalary')
      .where({ departmentId: In(departmentIds), active: true })
      .groupBy('employee.departmentId')
      .getRawMany<DepartmentStats & { departmentId: string }>();
    for (const { departmentId, ...stats } of rows) {
      result.set(departmentId, stats);
    }
    return result;
  }

  countActive(): Promise<number> {
    return this.departments.countBy({ active: true });
  }

  findActive(): Promise<Department[]> {
    return this.departments.find({
      where: { active: true },
      order: { id: 'ASC' },
    });
  }

  page(query: RawQuery): Promise<Page<Department>> {
    return findPage(this.departments, query);
  }
}
