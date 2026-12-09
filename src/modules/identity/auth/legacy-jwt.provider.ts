import {
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import {
  AuthenticationError,
  AuthenticationProvider,
  AuthenticationRegistry,
} from '@nestjs/authentication';
import { isObjectId } from '../../../shared/database/object-id.js';
import type { User } from '../users/user.entity.js';
import { UsersRepository } from '../users/users.repository.js';
import { AuthTokensService } from './auth-tokens.service.js';

export const ACCOUNT_DEACTIVATED =
  '🛑 Your account has been deactivated. Please contact support.';

/** The legacy `protect` middleware: `Authorization: Bearer <jwt>` with `{ userId }` claims. */
@Injectable()
export class LegacyJwtProvider extends AuthenticationProvider<User> {
  constructor(
    private readonly tokens: AuthTokensService,
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async authenticate(context: ExecutionContext) {
    const header = this.header(context, 'authorization');
    const token = header?.startsWith('Bearer')
      ? header.split(' ')[1]
      : undefined;
    if (!token) return null;

    let claims;
    try {
      claims = await this.tokens.verify(token);
    } catch (error) {
      if (error instanceof Error && error.name === 'TokenExpiredError') {
        throw new AuthenticationError('⏰ Token expired. Please login again.');
      }
      throw new AuthenticationError('🛑 Invalid token');
    }
    if (claims.type === 'refresh' || typeof claims.userId !== 'string') {
      throw new AuthenticationError('🛑 Invalid token');
    }

    const user = isObjectId(claims.userId)
      ? await this.users.findById(claims.userId.toLowerCase())
      : null;
    if (!user) throw new AuthenticationError('🛑 User not found');
    if (
      user.changedPasswordAt &&
      Math.floor(user.changedPasswordAt.getTime() / 1000) > claims.iat
    ) {
      throw new AuthenticationError(
        '🛑 Password changed recently. Please login again.',
      );
    }
    if (!user.active) throw new ForbiddenException(ACCOUNT_DEACTIVATED);
    return { user };
  }
}
