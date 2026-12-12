import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  type FieldError,
  LegacyValidationException,
} from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import type { Customer } from './customer.entity.js';
import {
  toCustomerResponse,
  type CustomerResponse,
} from './customer.response.js';
import { CustomersRepository } from './customers.repository.js';
import type { CreateCustomerDto } from './dto/create-customer.dto.js';
import type { UpdateCustomerDto } from './dto/update-customer.dto.js';

const CUSTOMER_NOT_FOUND = 'Customer not found';

const fieldError = (path: string, value: unknown, msg: string): FieldError => ({
  type: 'field',
  value,
  msg,
  path,
  location: 'body',
});

/** The customer columns the client sent (`organizationId` is stored as links). */
const columns = (dto: CreateCustomerDto | UpdateCustomerDto) =>
  Object.fromEntries(
    Object.entries(dto).filter(
      ([key, value]) => key !== 'organizationId' && value !== undefined,
    ),
  ) as Partial<Customer>;

const lowerCase = (ids: string[] | undefined) =>
  ids?.map((id) => id.toLowerCase());

@Injectable()
export class CustomersService {
  constructor(private readonly customers: CustomersRepository) {}

  /** Under an organization, the customer belongs to that organization only (legacy). */
  async create(
    dto: CreateCustomerDto,
    organizationId?: string,
  ): Promise<CustomerResponse> {
    const organizationIds = organizationId
      ? [organizationId]
      : (lowerCase(dto.organizationId) ?? []);
    await this.checkFields(dto, organizationIds, 'Email already in use');
    if (dto.phone && (await this.customers.phoneTaken(dto.phone))) {
      throw new ApiError('Phone number already exists', HttpStatus.BAD_REQUEST);
    }
    const customer = await this.customers.create(columns(dto), organizationIds);
    return this.respond(customer);
  }

  async list(query: RawQuery, organizationId?: string) {
    const page = await this.customers.page(query, organizationId);
    const organizations = await this.customers.organizationsOf(
      page.data.map((customer) => customer.id),
    );
    return {
      results: page.results,
      data: pickFields(
        page.data.map((customer) =>
          toCustomerResponse(customer, organizations.get(customer.id) ?? []),
        ),
        query.fields,
      ),
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string): Promise<CustomerResponse> {
    return this.respond(
      await this.require(id, `🛑 No document for this ID: ${id}`),
    );
  }

  async update(id: string, dto: UpdateCustomerDto): Promise<CustomerResponse> {
    const organizationIds = lowerCase(dto.organizationId);
    await this.checkFields(
      dto,
      organizationIds ?? [],
      'Email already in use by another customer',
      id,
    );
    if (dto.phone && (await this.customers.phoneTaken(dto.phone, id))) {
      throw new ApiError('Phone number already exists', HttpStatus.BAD_REQUEST);
    }
    await this.require(id, `🛑 No document for this ID: ${id}`);
    await this.customers.update(id, columns(dto), organizationIds);
    return this.respond(await this.require(id, CUSTOMER_NOT_FOUND));
  }

  async softDelete(id: string): Promise<CustomerResponse> {
    const customer = await this.require(id, CUSTOMER_NOT_FOUND);
    if (!(await this.customers.softDelete(id))) {
      throw new ApiError(CUSTOMER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    return this.respond(
      Object.assign(customer, { isDeleted: true, status: 'inactive' as const }),
    );
  }

  async delete(id: string): Promise<void> {
    if (!(await this.customers.delete(id))) {
      throw new ApiError(CUSTOMER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
  }

  async addOrganization(
    customerId: string,
    organizationId: string,
  ): Promise<CustomerResponse> {
    const customer = await this.require(customerId, CUSTOMER_NOT_FOUND);
    if (
      (await this.customers.missingOrganizations([organizationId])).length > 0
    ) {
      throw new ApiError('Organization not found', HttpStatus.NOT_FOUND);
    }
    if (!(await this.customers.addOrganization(customerId, organizationId))) {
      throw new ApiError(
        'Organization already exists for this customer',
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.respond(customer);
  }

  async removeOrganization(
    customerId: string,
    organizationId: string,
  ): Promise<CustomerResponse> {
    const customer = await this.require(customerId, CUSTOMER_NOT_FOUND);
    if (
      !(await this.customers.removeOrganization(customerId, organizationId))
    ) {
      throw new ApiError(
        'Organization not found for this customer',
        HttpStatus.NOT_FOUND,
      );
    }
    return this.respond(customer);
  }

  /** The legacy validator's database checks, plus organizations that must exist. */
  private async checkFields(
    dto: CreateCustomerDto | UpdateCustomerDto,
    organizationIds: string[],
    emailMessage: string,
    exceptId?: string,
  ): Promise<void> {
    const errors: FieldError[] = [];
    if (dto.email && (await this.customers.emailTaken(dto.email, exceptId))) {
      errors.push(fieldError('email', dto.email, emailMessage));
    }
    const missing = await this.customers.missingOrganizations(organizationIds);
    if (missing.length > 0) {
      errors.push(
        fieldError(
          'organizationId',
          dto.organizationId,
          'Organization not found',
        ),
      );
    }
    if (errors.length) throw new LegacyValidationException(errors);
  }

  private async require(id: string, message: string): Promise<Customer> {
    const customer = await this.customers.findById(id);
    if (!customer) throw new ApiError(message, HttpStatus.NOT_FOUND);
    return customer;
  }

  private async respond(customer: Customer): Promise<CustomerResponse> {
    const organizations = await this.customers.organizationsOf([customer.id]);
    return toCustomerResponse(customer, organizations.get(customer.id) ?? []);
  }
}
