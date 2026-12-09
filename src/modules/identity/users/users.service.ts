import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { LegacyValidationException } from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import { EmailService } from '../../../shared/email/email.service.js';
import { CredentialsService } from '../auth/credentials.service.js';
import type { NewUserDto } from './dto/new-user.dto.js';
import type { UpdateMyDataDto } from './dto/update-my-data.dto.js';
import type { User, UserRole } from './user.entity.js';
import { toUserResponse, type UserResponse } from './user.response.js';
import { UsersRepository } from './users.repository.js';

const WELCOME_SUBJECT = 'Welcome to Akhdar Company!';
const WELCOME_MESSAGE =
  'Your account has been successfully created!\nThank you for joining us.';

export interface NewAccount {
  role?: UserRole;
  /** Message for an email that is already registered (differs per legacy route). */
  duplicateMessage: string;
  /** Columns set on insert besides the profile (id, refresh token). */
  extra?: Partial<User>;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly users: UsersRepository,
    private readonly credentials: CredentialsService,
    private readonly email: EmailService,
  ) {}

  async respond(user: User): Promise<UserResponse> {
    const organizations = await this.users.organizationIds([user.id]);
    return toUserResponse(user, organizations.get(user.id) ?? []);
  }

  /** Sign-up and admin creation. Only whitelisted fields reach the row (no role from sign-up). */
  async create(dto: NewUserDto, account: NewAccount): Promise<UserResponse> {
    const email = dto.email.toLowerCase();
    if (await this.users.emailTaken(email)) {
      throw new ApiError(account.duplicateMessage, HttpStatus.BAD_REQUEST);
    }
    const organizationIds = (dto.organizations ?? [])
      .map((organization) => organization.organization_id?.toLowerCase())
      .filter((id): id is string => typeof id === 'string');
    const [missing] = await this.users.missingOrganizations(organizationIds);
    if (missing) {
      throw LegacyValidationException.single(
        'organizations',
        'Organization not found',
        missing,
      );
    }

    let user: User;
    try {
      user = await this.users.create(
        {
          ...account.extra,
          name: dto.name,
          email,
          phone: dto.phone ?? null,
          passwordHash: await this.credentials.hash(dto.password),
          position: dto.position ?? null,
          ...(account.role ? { role: account.role } : {}),
        },
        organizationIds,
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(account.duplicateMessage, HttpStatus.BAD_REQUEST);
      }
      throw error;
    }
    this.email.sendInBackground(user.email, WELCOME_SUBJECT, WELCOME_MESSAGE);
    return toUserResponse(user, [...new Set(organizationIds)].sort());
  }

  async list(query: RawQuery) {
    const page = await this.users.page(query);
    const organizations = await this.users.organizationIds(
      page.data.map((user) => user.id),
    );
    const data = page.data.map((user) =>
      toUserResponse(user, organizations.get(user.id) ?? []),
    );
    return {
      results: page.results,
      data: pickFields(data, query.fields),
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string): Promise<UserResponse> {
    const user = await this.users.findById(id);
    if (!user)
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    return this.respond(user);
  }

  async updateRole(
    id: string,
    role: UserRole | undefined,
  ): Promise<UserResponse> {
    if (!role) {
      throw new ApiError(
        '🛑 Role is required to update the user',
        HttpStatus.BAD_REQUEST,
      );
    }
    const user = await this.users.findById(id);
    if (!user) {
      throw new ApiError(
        `🛑 Cannot update. No user found with ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    await this.users.update(id, { role });
    return this.respond(Object.assign(user, { role }));
  }

  async setActive(id: string, active: boolean): Promise<void> {
    const user = await this.users.findById(id);
    // Legacy threw a plain Error here (a 500); a missing user is a 404.
    if (!user)
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    await this.users.update(id, { active });
  }

  async updateMyData(user: User, dto: UpdateMyDataDto): Promise<UserResponse> {
    const changes: Partial<User> = {};
    if (dto.name !== undefined) changes.name = dto.name;
    if (dto.email !== undefined) changes.email = dto.email.toLowerCase();
    if (typeof dto.phone === 'string' || typeof dto.phone === 'number') {
      changes.phone = String(dto.phone);
    }
    if (
      changes.email &&
      (await this.users.emailTaken(changes.email, user.id))
    ) {
      throw new ApiError(
        '🛑 This email is already in use.',
        HttpStatus.BAD_REQUEST,
      );
    }
    try {
      await this.users.update(user.id, changes);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(
          '🛑 This email is already in use.',
          HttpStatus.BAD_REQUEST,
        );
      }
      throw error;
    }
    return this.respond(Object.assign(user, changes));
  }
}
