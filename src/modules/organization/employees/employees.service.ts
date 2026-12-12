import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  type FieldError,
  LegacyValidationException,
} from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import { DocumentStorage } from '../../../shared/files/document-storage.js';
import { ImageStorage } from '../../../shared/files/image-storage.js';
import type { UploadedFile } from '../../../shared/files/uploaded-file.js';
import type { User } from '../../identity/users/user.entity.js';
import type { CreateEmployeeDto } from './dto/create-employee.dto.js';
import type { ShiftDto } from './dto/employee-fields.js';
import type { UpdateEmployeeDto } from './dto/update-employee.dto.js';
import {
  assertAssignable,
  assertCanManage,
  bonusFor,
} from './employee-roles.js';
import type { Employee, EmployeeShift } from './employee.entity.js';
import { toEmployeeResponse } from './employee.response.js';
import { EmployeesRepository } from './employees.repository.js';

const AVATAR_FOLDER = 'ERP/users';

const fieldError = (path: string, value: unknown, msg: string): FieldError => ({
  type: 'field',
  value,
  msg,
  path,
  location: 'body',
});

const toShift = (shift: ShiftDto): EmployeeShift => ({
  start: shift.start ? new Date(shift.start) : null,
  end: shift.end ? new Date(shift.end) : null,
});

type ReferenceFields = Pick<
  UpdateEmployeeDto,
  'email' | 'nationalId' | 'manager' | 'department'
>;

@Injectable()
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  constructor(
    private readonly employees: EmployeesRepository,
    private readonly images: ImageStorage,
    private readonly documents: DocumentStorage,
  ) {}

  async create(dto: CreateEmployeeDto, actor: User, avatar?: UploadedFile) {
    await this.checkReferences(dto);
    const role = dto.role ?? 'employee';
    assertAssignable(role, actor.role);

    const avatarUrl = avatar ? await this.uploadAvatar(avatar) : undefined;
    try {
      const employee = await this.employees.create(
        {
          name: dto.name,
          email: dto.email,
          phone: dto.phone,
          nationalId: dto.nationalId,
          jobTitle: dto.jobTitle,
          departmentId: dto.department.toLowerCase(),
          workLocation: dto.workLocation,
          role: role as Employee['role'],
          managerId: dto.manager?.toLowerCase() ?? null,
          salary: dto.salary,
          employmentDate: new Date(dto.employmentDate),
          levelOfExperience:
            dto.levelOfExperience as Employee['levelOfExperience'],
          employmentType: dto.employmentType as Employee['employmentType'],
          alternativePhone: dto.alternativePhone ?? null,
          birthDate: dto.birthDate ? new Date(dto.birthDate) : null,
          bonus: dto.bonus || bonusFor(dto.levelOfExperience, dto.salary),
          address: dto.address ?? null,
          avatar: avatarUrl ?? null,
          ...(dto.shift ? { shift: toShift(dto.shift) } : {}),
        },
        new Date(),
      );
      return toEmployeeResponse(employee);
    } catch (error) {
      if (avatarUrl) await this.images.delete(avatarUrl);
      throw this.duplicate(error);
    }
  }

  async list(query: RawQuery) {
    const page = await this.employees.page(query);
    return {
      data: pickFields(
        page.data.map((employee) => toEmployeeResponse(employee, 'list')),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const employee = await this.employees.findWithRelations(id);
    if (!employee) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return toEmployeeResponse(employee, 'detail');
  }

  async update(
    id: string,
    dto: UpdateEmployeeDto,
    actor: User,
    avatar?: UploadedFile,
  ) {
    await this.checkReferences(dto, id);
    const employee = await this.employees.findById(id);
    if (!employee) {
      throw new ApiError(
        `🛑 Cannot update. No employee found with ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    if (dto.role !== undefined && dto.role !== employee.role) {
      assertAssignable(dto.role, actor.role, { notAboveActor: true });
    }

    const changes: Partial<Employee> = {};
    const copy = <K extends keyof Employee & keyof UpdateEmployeeDto>(
      key: K,
    ) => {
      if (dto[key] !== undefined) {
        (changes as Record<string, unknown>)[key] = dto[key];
      }
    };
    for (const key of [
      'name',
      'email',
      'phone',
      'nationalId',
      'jobTitle',
      'workLocation',
      'salary',
      'levelOfExperience',
      'employmentType',
      'alternativePhone',
      'bonus',
      'address',
    ] as const) {
      copy(key);
    }
    if (dto.department !== undefined) {
      changes.departmentId = dto.department.toLowerCase();
    }
    if (dto.manager !== undefined)
      changes.managerId = dto.manager.toLowerCase();
    if (dto.employmentDate !== undefined) {
      changes.employmentDate = new Date(dto.employmentDate);
    }
    if (dto.birthDate !== undefined)
      changes.birthDate = new Date(dto.birthDate);
    if (dto.shift !== undefined) changes.shift = toShift(dto.shift);
    if (dto.levelOfExperience !== undefined && !dto.bonus) {
      changes.bonus = bonusFor(
        dto.levelOfExperience,
        dto.salary ?? employee.salary,
      );
    }
    if (changes.salary === employee.salary) delete changes.salary;

    const newAvatar = avatar ? await this.uploadAvatar(avatar) : dto.avatar;
    if (newAvatar !== undefined) changes.avatar = newAvatar;

    try {
      await this.employees.update(id, changes);
    } catch (error) {
      if (avatar && newAvatar) await this.images.delete(newAvatar);
      throw this.duplicate(error);
    }
    if (
      newAvatar !== undefined &&
      employee.avatar &&
      newAvatar !== employee.avatar
    ) {
      await this.images.delete(employee.avatar);
    }
    return toEmployeeResponse((await this.employees.findById(id)) ?? employee);
  }

  async delete(id: string, actor: User): Promise<void> {
    const employee = await this.employees.findById(id);
    if (!employee) {
      throw new ApiError(
        `🛑 Cannot delete. No employee found with ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    assertCanManage(employee.role, actor.role, 'delete');
    await this.employees.deactivate(id, new Date());
    if (employee.avatar) await this.images.delete(employee.avatar);
  }

  async activate(id: string, actor: User) {
    const employee = await this.employees.findById(id);
    if (!employee) {
      throw new ApiError(
        `🛑 Cannot activate. No employee found with ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    assertCanManage(employee.role, actor.role, 'activate');
    await this.employees.activate(id);
    return toEmployeeResponse((await this.employees.findById(id)) ?? employee);
  }

  async addDocuments(id: string, files: UploadedFile[]) {
    if (!(await this.employees.findById(id))) {
      throw new ApiError('🛑 Employee not found', HttpStatus.NOT_FOUND);
    }
    if (files.length === 0) {
      throw new ApiError(
        '🛑 Please upload at least one document (PDF)',
        HttpStatus.BAD_REQUEST,
      );
    }
    let uploaded: Awaited<ReturnType<DocumentStorage['upload']>> = [];
    try {
      uploaded = await this.documents.upload(files);
      await this.employees.addDocuments(id, uploaded);
    } catch (error) {
      this.logger.error('Employee documents upload failed', {
        employeeId: id,
        error: error instanceof Error ? error.message : String(error),
      });
      if (uploaded.length > 0) {
        await this.documents
          .delete(uploaded.map((document) => document.fileId))
          .catch((cleanup: unknown) =>
            this.logger.error('Uploaded documents not cleaned up', {
              employeeId: id,
              error:
                cleanup instanceof Error ? cleanup.message : String(cleanup),
            }),
          );
      }
      throw new ApiError(
        '🛑 Failed to upload employee documents',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const employee = await this.employees.findById(id);
    return {
      employee: employee ? toEmployeeResponse(employee) : undefined,
      uploadedCount: uploaded.length,
      documents: uploaded,
    };
  }

  async deleteDocument(id: string, fileId: string): Promise<void> {
    const employee = await this.employees.findById(id);
    if (!employee) {
      throw new ApiError('🛑 Employee not found', HttpStatus.NOT_FOUND);
    }
    if (!employee.documents.some((document) => document.fileId === fileId)) {
      throw new ApiError('🛑 Document not found', HttpStatus.NOT_FOUND);
    }
    try {
      await this.documents.delete([fileId]);
    } catch (error) {
      this.logger.error('Employee document delete failed', {
        employeeId: id,
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ApiError(
        '🚫 Failed to delete all files from Google Drive',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    await this.employees.removeDocument(id, fileId);
  }

  /** The legacy validator checks that need the database: uniqueness and references. */
  private async checkReferences(
    dto: ReferenceFields,
    exceptId?: string,
  ): Promise<void> {
    const errors: FieldError[] = [];
    if (
      dto.email !== undefined &&
      (await this.employees.emailTaken(dto.email, exceptId))
    ) {
      errors.push(fieldError('email', dto.email, 'Email already exists'));
    }
    if (
      dto.nationalId !== undefined &&
      (await this.employees.nationalIdTaken(dto.nationalId, exceptId))
    ) {
      errors.push(
        fieldError('nationalId', dto.nationalId, 'National ID already exists'),
      );
    }
    if (dto.manager !== undefined) {
      const managerId = dto.manager.toLowerCase();
      if (exceptId && managerId === exceptId) {
        errors.push(
          fieldError(
            'manager',
            dto.manager,
            'Employee cannot be their own manager',
          ),
        );
      } else if (!(await this.employees.activeManagerExists(managerId))) {
        errors.push(
          fieldError(
            'manager',
            dto.manager,
            'Manager not found or is not active',
          ),
        );
      }
    }
    if (
      dto.department !== undefined &&
      !(await this.employees.departmentExists(dto.department.toLowerCase()))
    ) {
      errors.push(
        fieldError('department', dto.department, 'Department not found'),
      );
    }
    if (errors.length) throw new LegacyValidationException(errors);
  }

  private async uploadAvatar(file: UploadedFile): Promise<string> {
    try {
      return (await this.images.upload(file, AVATAR_FOLDER)).url;
    } catch (error) {
      this.logger.error('Avatar upload failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ApiError('Upload failed', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  private duplicate(error: unknown): unknown {
    if (!isUniqueViolation(error)) return error;
    const constraint = (error as { constraint?: unknown }).constraint;
    return new ApiError(
      constraint === 'uq_employees_national_id'
        ? '🛑 National ID already exists'
        : '🛑 Email already exists',
      HttpStatus.BAD_REQUEST,
    );
  }
}
