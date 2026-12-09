import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { isObjectId, newObjectId } from '../../../shared/database/object-id.js';
import type { NewUserDto } from '../users/dto/new-user.dto.js';
import type { User } from '../users/user.entity.js';
import { UsersRepository } from '../users/users.repository.js';
import { UsersService } from '../users/users.service.js';
import { AuthTokensService } from './auth-tokens.service.js';
import { CredentialsService } from './credentials.service.js';
import { ACCOUNT_DEACTIVATED } from './legacy-jwt.provider.js';

const INVALID_CREDENTIALS = '🛑 Invalid email or password';
const INVALID_REFRESH = 'Invalid refresh token';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly accounts: UsersService,
    private readonly credentials: CredentialsService,
    private readonly tokens: AuthTokensService,
  ) {}

  async signUp(dto: NewUserDto) {
    const id = newObjectId();
    const { accessToken, refreshToken, refreshTokenHash, refreshTokenExpires } =
      await this.tokens.issue(id);
    const user = await this.accounts.create(dto, {
      duplicateMessage: '🛑 Email already in use',
      extra: { id, refreshTokenHash, refreshTokenExpires },
    });
    return { user, accessToken, refreshToken };
  }

  /** The password is checked before the account state, so a wrong password reveals nothing. */
  async logIn(email: string, password: string) {
    const user = await this.users.findByEmail(email);
    const check = await this.credentials.verify(password, user?.passwordHash);
    if (!user || !check.valid) {
      throw new ApiError(INVALID_CREDENTIALS, HttpStatus.UNAUTHORIZED);
    }
    if (!user.active)
      throw new ApiError(ACCOUNT_DEACTIVATED, HttpStatus.FORBIDDEN);

    const { accessToken, refreshToken, refreshTokenHash, refreshTokenExpires } =
      await this.tokens.issue(user.id);
    await this.users.update(user.id, {
      refreshTokenHash,
      refreshTokenExpires,
      ...(check.rehash ? { passwordHash: check.rehash } : {}),
    });
    return {
      user: await this.accounts.respond(user),
      accessToken,
      refreshToken,
    };
  }

  async refresh(token: unknown) {
    if (typeof token !== 'string' || token === '') {
      throw new ApiError('Refresh token required', HttpStatus.UNAUTHORIZED);
    }
    let userId: unknown;
    let type: unknown;
    try {
      ({ userId, type } = await this.tokens.verify(token));
    } catch {
      throw new ApiError(INVALID_REFRESH, HttpStatus.UNAUTHORIZED);
    }
    if (type !== 'refresh' || !isObjectId(userId)) {
      throw new ApiError(INVALID_REFRESH, HttpStatus.UNAUTHORIZED);
    }
    const user = await this.users.findById(userId.toLowerCase());
    if (!user) throw new ApiError('User not found', HttpStatus.NOT_FOUND);
    if (!AuthTokensService.matches(token, user.refreshTokenHash)) {
      throw new ApiError(INVALID_REFRESH, HttpStatus.UNAUTHORIZED);
    }
    return { accessToken: await this.tokens.signAccessToken(user.id) };
  }

  async logout(user: User) {
    await this.users.update(user.id, {
      refreshTokenHash: null,
      refreshTokenExpires: null,
    });
    return { message: 'Logged out successfully' };
  }
}
