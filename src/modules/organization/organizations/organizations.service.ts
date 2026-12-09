import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  type FieldError,
  LegacyValidationException,
} from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import type { User } from '../../identity/users/user.entity.js';
import type { CreateOrganizationDto } from './dto/create-organization.dto.js';
import type { UpdateOrganizationDto } from './dto/update-organization.dto.js';
import type { Organization } from './organization.entity.js';
import {
  toOrganizationResponse,
  type OrganizationResponse,
} from './organization.response.js';
import { OrganizationsRepository } from './organizations.repository.js';

const EMAIL_IN_USE = 'Email already in use by another organization';
const NOT_FOUND = 'Organization not found';

const emailError = (email: string): FieldError => ({
  type: 'field',
  value: email,
  msg: EMAIL_IN_USE,
  path: 'email',
  location: 'body',
});

/** The fields the client sent, as entity columns (undeclared DTO properties are undefined). */
const definedFields = (
  dto: CreateOrganizationDto | UpdateOrganizationDto,
): Partial<Organization> =>
  Object.fromEntries(
    Object.entries(dto).filter(([, value]) => value !== undefined),
  );

@Injectable()
export class OrganizationsService {
  constructor(private readonly organizations: OrganizationsRepository) {}

  async create(dto: CreateOrganizationDto): Promise<OrganizationResponse> {
    const userId = dto.userId.toLowerCase();
    const errors: FieldError[] = [];
    if (await this.organizations.emailTaken(dto.email)) {
      errors.push(emailError(dto.email));
    }
    if (!(await this.organizations.userExists(userId))) {
      errors.push({
        type: 'field',
        value: dto.userId,
        msg: 'User not found',
        path: 'userId',
        location: 'body',
      });
    }
    if (errors.length) throw new LegacyValidationException(errors);

    try {
      const organization = await this.organizations.create(
        Object.assign(definedFields(dto), { userId }),
      );
      return toOrganizationResponse(organization, { employeeCount: 1 });
    } catch (error) {
      throw this.duplicateEmail(error);
    }
  }

  async list(query: RawQuery, viewer: User) {
    const page = await this.organizations.page(
      query,
      viewer.role === 'admin' ? undefined : viewer.id,
    );
    const counts = await this.organizations.memberCounts(
      page.data.map((organization) => organization.id),
    );
    return {
      results: page.results,
      data: pickFields(
        page.data.map((organization) =>
          toOrganizationResponse(organization, {
            employeeCount: counts.get(organization.id) ?? 0,
          }),
        ),
        query.fields,
      ),
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string, viewer: User): Promise<OrganizationResponse> {
    const organization = await this.organizations.findWithOwner(id);
    if (!organization) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    this.assertOwner(organization, viewer, 'access');
    const [customers, counts] = await Promise.all([
      this.organizations.activeCustomers(id),
      this.organizations.memberCounts([id]),
    ]);
    return toOrganizationResponse(organization, {
      customers,
      employeeCount: counts.get(id) ?? 0,
    });
  }

  async update(
    id: string,
    dto: UpdateOrganizationDto,
    viewer: User,
  ): Promise<OrganizationResponse> {
    if (
      dto.email !== undefined &&
      (await this.organizations.emailTaken(dto.email, id))
    ) {
      throw new LegacyValidationException([emailError(dto.email)]);
    }
    const organization = await this.organizations.findById(id);
    if (!organization) throw new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
    this.assertOwner(organization, viewer, 'update');

    const changes = definedFields(dto);
    if (Object.keys(changes).length > 0) {
      try {
        await this.organizations.update(id, changes);
      } catch (error) {
        throw this.duplicateEmail(error);
      }
    }
    const updated = (await this.organizations.findById(id)) ?? organization;
    const counts = await this.organizations.memberCounts([id]);
    return toOrganizationResponse(updated, {
      employeeCount: counts.get(id) ?? 0,
    });
  }

  async delete(id: string, viewer: User): Promise<void> {
    const organization = await this.organizations.findById(id);
    if (!organization) throw new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
    this.assertOwner(organization, viewer, 'delete');
    await this.organizations.delete(id);
  }

  /** Legacy rule: only admins may act on organizations owned by someone else. */
  private assertOwner(
    organization: Organization,
    viewer: User,
    action: 'access' | 'update' | 'delete',
  ): void {
    if (viewer.role !== 'admin' && organization.userId !== viewer.id) {
      throw new ApiError(
        `Unauthorized to ${action} this organization`,
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private duplicateEmail(error: unknown): unknown {
    return isUniqueViolation(error)
      ? new ApiError('Email already exists', HttpStatus.BAD_REQUEST)
      : error;
  }
}
