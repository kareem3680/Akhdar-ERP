import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { LegacyValidationException } from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import type { User } from '../../identity/users/user.entity.js';
import type { CreateSupplierDto } from './dto/create-supplier.dto.js';
import type { ContactPersonDto } from './dto/supplier-fields.js';
import type { UpdateSupplierDto } from './dto/update-supplier.dto.js';
import type { Supplier, SupplierContactPerson } from './supplier.entity.js';
import {
  toSupplierResponse,
  type SupplierResponse,
} from './supplier.response.js';
import { SuppliersRepository } from './suppliers.repository.js';

const EMAIL_EXISTS = '🛑 Email already exists';
const PHONE_EXISTS = '🛑 Phone number already exists';
const notFound = (id: string) =>
  new ApiError(`🛑 No supplier found with ID: ${id}`, HttpStatus.NOT_FOUND);

const COLUMNS = [
  'name',
  'email',
  'address',
  'phone',
  'taxId',
  'website',
  'paymentTerms',
  'currency',
  'rating',
  'notes',
  'status',
] as const;

const organizationIds = (value: string | string[] | undefined) =>
  value === undefined
    ? undefined
    : (Array.isArray(value) ? value : [value]).map((id) => id.toLowerCase());

/** Legacy assignment of `contactPerson`: the given object replaces the whole contact. */
const contact = (dto: ContactPersonDto): SupplierContactPerson => ({
  name: dto.name ?? null,
  position: dto.position ?? null,
  phone: dto.phone ?? null,
  email: dto.email ?? null,
});

const columns = (dto: CreateSupplierDto | UpdateSupplierDto) => {
  const changes: Partial<Supplier> = Object.fromEntries(
    COLUMNS.filter((key) => dto[key] !== undefined).map((key) => [
      key,
      dto[key],
    ]),
  );
  if (dto.contactPerson) changes.contactPerson = contact(dto.contactPerson);
  return changes;
};

@Injectable()
export class SuppliersService {
  constructor(private readonly suppliers: SuppliersRepository) {}

  async create(dto: CreateSupplierDto, user: User): Promise<SupplierResponse> {
    const organizations = organizationIds(dto.organizationId) ?? [];
    await this.checkOrganizations(organizations, dto.organizationId);
    await this.checkUnique(dto);
    try {
      const supplier = await this.suppliers.create(
        { ...columns(dto), createdById: user.id },
        organizations,
      );
      return this.respond(supplier);
    } catch (error) {
      throw this.duplicate(error);
    }
  }

  async list(query: RawQuery, organizationId?: string) {
    const page = await this.suppliers.page(query, organizationId);
    const organizations = await this.suppliers.organizationsOf(
      page.data.map((supplier) => supplier.id),
    );
    return {
      data: pickFields(
        page.data.map((supplier) =>
          toSupplierResponse(
            supplier,
            organizations.get(supplier.id) ?? [],
            true,
          ),
        ),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string): Promise<SupplierResponse> {
    const supplier = await this.suppliers.findWithCreator(id);
    if (!supplier) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return this.respond(supplier, true);
  }

  async update(id: string, dto: UpdateSupplierDto): Promise<SupplierResponse> {
    const supplier = await this.suppliers.findById(id);
    if (!supplier) throw notFound(id);
    const organizations = organizationIds(dto.organizationId);
    await this.checkOrganizations(organizations ?? [], dto.organizationId);
    await this.checkUnique(
      {
        email: dto.email !== supplier.email ? dto.email : undefined,
        phone: dto.phone !== supplier.phone ? dto.phone : undefined,
      },
      id,
    );
    try {
      await this.suppliers.update(id, columns(dto), organizations);
    } catch (error) {
      throw this.duplicate(error);
    }
    return this.respond((await this.suppliers.findById(id)) ?? supplier);
  }

  async delete(id: string): Promise<void> {
    if (!(await this.suppliers.delete(id))) throw notFound(id);
  }

  async softDelete(id: string): Promise<SupplierResponse> {
    const supplier = await this.suppliers.findById(id);
    if (!supplier || !(await this.suppliers.softDelete(id))) {
      throw notFound(id);
    }
    return this.respond(supplier);
  }

  async addOrganization(
    supplierId: string,
    organizationId: string,
  ): Promise<SupplierResponse> {
    const supplier = await this.suppliers.findById(supplierId);
    if (!supplier) throw notFound(supplierId);
    if (
      (await this.suppliers.missingOrganizations([organizationId])).length > 0
    ) {
      throw new ApiError('Organization not found', HttpStatus.NOT_FOUND);
    }
    if (!(await this.suppliers.addOrganization(supplierId, organizationId))) {
      throw new ApiError(
        '🛑 Organization already exists for this supplier',
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.respond(supplier);
  }

  private async checkOrganizations(
    ids: string[],
    value: unknown,
  ): Promise<void> {
    if ((await this.suppliers.missingOrganizations(ids)).length > 0) {
      throw LegacyValidationException.single(
        'organizationId',
        'Organization not found',
        value,
        'body',
      );
    }
  }

  /** Legacy checks among suppliers that are not soft-deleted: email first, then phone. */
  private async checkUnique(
    fields: { email?: string; phone?: string },
    exceptId?: string,
  ): Promise<void> {
    if (
      fields.email &&
      (await this.suppliers.taken('email', fields.email, exceptId))
    ) {
      throw new ApiError(EMAIL_EXISTS, HttpStatus.BAD_REQUEST);
    }
    if (
      fields.phone &&
      (await this.suppliers.taken('phone', fields.phone, exceptId))
    ) {
      throw new ApiError(PHONE_EXISTS, HttpStatus.BAD_REQUEST);
    }
  }

  private async respond(
    supplier: Supplier,
    populated = false,
  ): Promise<SupplierResponse> {
    const organizations = await this.suppliers.organizationsOf([supplier.id]);
    return toSupplierResponse(
      supplier,
      organizations.get(supplier.id) ?? [],
      populated,
    );
  }

  /** The unique indexes also cover soft-deleted suppliers (as the legacy indexes did). */
  private duplicate(error: unknown): unknown {
    if (!isUniqueViolation(error)) return error;
    const constraint = (error as { constraint?: unknown }).constraint;
    return new ApiError(
      constraint === 'uq_suppliers_phone' ? PHONE_EXISTS : EMAIL_EXISTS,
      HttpStatus.BAD_REQUEST,
    );
  }
}
