import { randomInt } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  type FieldError,
  LegacyValidationException,
} from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import type { User } from '../../identity/users/user.entity.js';
import type { Department } from './department.entity.js';
import {
  toDepartmentEmployee,
  toDepartmentResponse,
} from './department.response.js';
import { DepartmentsRepository } from './departments.repository.js';
import type { CreateDepartmentDto } from './dto/create-department.dto.js';
import type { UpdateDepartmentDto } from './dto/update-department.dto.js';

const NAME_TAKEN = 'Department name already exists';
const LISTED_EMPLOYEES = 10;

const fieldError = (path: string, value: unknown, msg: string): FieldError => ({
  type: 'field',
  value,
  msg,
  path,
  location: 'body',
});

/** Legacy code: first three letters of the name, uppercased, plus three random digits. */
const generateCode = (name: string): string =>
  `${name.substring(0, 3).toUpperCase()}${randomInt(100, 1000)}`;

/** The client's fields as a plain object (lowercased manager id). */
type DepartmentInput = Partial<
  Pick<UpdateDepartmentDto, keyof UpdateDepartmentDto>
>;

@Injectable()
export class DepartmentsService {
  constructor(private readonly departments: DepartmentsRepository) {}

  async create(dto: CreateDepartmentDto, creator: User) {
    await this.checkReferences(dto);
    const { manager, code: _ignored, ...fields } = this.defined(dto);
    try {
      const department = await this.departments.create({
        ...fields,
        name: dto.name.toLowerCase(),
        code: generateCode(dto.name),
        managerId: manager ?? null,
        createdById: creator.id,
      });
      return toDepartmentResponse(department);
    } catch (error) {
      throw this.duplicateName(error);
    }
  }

  async list(query: RawQuery) {
    const page = await this.departments.page(query);
    const stats = await this.departments.stats(page.data.map((d) => d.id));
    return {
      data: pickFields(
        page.data.map((department) => ({
          ...toDepartmentResponse(department),
          ...stats.get(department.id),
        })),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const department = await this.departments.findById(id);
    if (!department) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    const [employees, stats] = await Promise.all([
      this.departments.activeEmployees(id, LISTED_EMPLOYEES),
      this.departments.stats([id]),
    ]);
    return {
      ...toDepartmentResponse(department),
      employees: employees.map((employee) => toDepartmentEmployee(employee)),
      stats: stats.get(id),
    };
  }

  async update(id: string, dto: UpdateDepartmentDto) {
    await this.checkReferences(dto, id);
    const department = await this.departments.findById(id);
    if (!department) {
      throw new ApiError(
        `🛑 Cannot update. No department found with ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    const { manager, ...fields } = this.defined(dto);
    const changes: Partial<Department> = {
      ...fields,
      ...(fields.name !== undefined ? { name: fields.name.toLowerCase() } : {}),
      ...(manager !== undefined ? { managerId: manager } : {}),
    };
    if (Object.keys(changes).length > 0) {
      try {
        await this.departments.update(id, changes);
      } catch (error) {
        throw this.duplicateName(error);
      }
    }
    return toDepartmentResponse(
      (await this.departments.findById(id)) ?? department,
    );
  }

  async delete(id: string): Promise<void> {
    const active = await this.departments.countActiveEmployees(id);
    if (active > 0) {
      throw new ApiError(
        `Cannot delete department. It has ${active} active employee(s).`,
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!(await this.departments.findById(id))) {
      throw new ApiError(
        `🛑 Cannot delete. No department found with ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    await this.departments.delete(id);
  }

  async overview() {
    const departments = await this.departments.findActive();
    const stats = await this.departments.stats(departments.map((d) => d.id));
    const rows = departments.map((department) => ({
      departmentId: department.id,
      name: department.name,
      code: department.code,
      ...stats.get(department.id),
    }));
    const totalEmployees = rows.reduce(
      (sum, row) => sum + (row.employeeCount ?? 0),
      0,
    );
    const totalSalaries = rows.reduce(
      (sum, row) => sum + (row.totalSalary ?? 0),
      0,
    );
    return {
      totalDepartments: departments.length,
      totalEmployees,
      totalSalaries,
      avgSalary: totalEmployees > 0 ? totalSalaries / totalEmployees : 0,
      stats: rows,
    };
  }

  /** The legacy uniqueness checks (name case-insensitive, code) and the manager reference. */
  private async checkReferences(
    dto: CreateDepartmentDto | UpdateDepartmentDto,
    exceptId?: string,
  ): Promise<void> {
    const errors: FieldError[] = [];
    if (
      dto.name !== undefined &&
      (await this.departments.nameTaken(dto.name, exceptId))
    ) {
      errors.push(fieldError('name', dto.name, NAME_TAKEN));
    }
    if (
      dto.code !== undefined &&
      (await this.departments.codeTaken(dto.code, exceptId))
    ) {
      errors.push(
        fieldError('code', dto.code, 'Department code already exists'),
      );
    }
    if (
      dto.manager !== undefined &&
      !(await this.departments.employeeExists(dto.manager.toLowerCase()))
    ) {
      errors.push(
        fieldError('manager', dto.manager, 'Manager employee not found'),
      );
    }
    if (errors.length) throw new LegacyValidationException(errors);
  }

  /** The fields the client sent (undeclared DTO properties are undefined). */
  private defined(
    dto: CreateDepartmentDto | UpdateDepartmentDto,
  ): DepartmentInput {
    const fields: DepartmentInput = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    );
    if (fields.manager !== undefined) {
      fields.manager = fields.manager.toLowerCase();
    }
    return fields;
  }

  private duplicateName(error: unknown): unknown {
    return isUniqueViolation(error)
      ? new ApiError(`🛑 ${NAME_TAKEN}`, HttpStatus.BAD_REQUEST)
      : error;
  }
}
