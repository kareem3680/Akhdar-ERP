import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { EmailService } from '../../../shared/email/email.service.js';
import { AuthTokensService } from '../auth/auth-tokens.service.js';
import { CredentialsService } from '../auth/credentials.service.js';
import type { User } from '../users/user.entity.js';
import { UsersRepository } from '../users/users.repository.js';
import { UsersService } from '../users/users.service.js';

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 2 * 60 * 1000;
const REQUEST_WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 5;
const MAX_VERIFY_ATTEMPTS = 5;
const INVALID_CODE = '🛑 Invalid or expired reset code';

const hashCode = (code: string) =>
  createHash('sha256').update(code).digest('hex');

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}

const CLEARED_CODE: Partial<User> = {
  passwordResetCode: null,
  passwordResetCodeExpiresAt: null,
  passwordResetCodeVerified: null,
  passwordResetAttempts: 0,
};

@Injectable()
export class PasswordService {
  constructor(
    private readonly users: UsersRepository,
    private readonly accounts: UsersService,
    private readonly credentials: CredentialsService,
    private readonly tokens: AuthTokensService,
    private readonly email: EmailService,
  ) {}

  async updateMyPassword(
    user: User,
    currentPassword: string,
    newPassword: string,
  ) {
    const check = await this.credentials.verify(
      currentPassword,
      user.passwordHash,
    );
    if (!check.valid) {
      throw new ApiError(
        '🛑 Current or new password is invalid. Please check and try again.',
        HttpStatus.BAD_REQUEST,
      );
    }
    const { accessToken, refreshToken, refreshTokenHash, refreshTokenExpires } =
      await this.tokens.issue(user.id);
    await this.users.update(user.id, {
      passwordHash: await this.credentials.hash(newPassword),
      changedPasswordAt: new Date(),
      refreshTokenHash,
      refreshTokenExpires,
    });
    return {
      user: await this.accounts.respond(user),
      accessToken,
      refreshToken,
    };
  }

  async sendResetCode(email: string): Promise<void> {
    const user = await this.requireUser(email);
    const now = Date.now();
    const code = await this.storeNewCode(user, now);
    try {
      await this.email.send(
        user.email,
        'Reset your password',
        `Hello ${user.name}, your reset code is ${code}. It expires in 10 minutes.`,
      );
    } catch {
      await this.users.update(user.id, CLEARED_CODE);
      throw new ApiError(
        '🛑 Failed to send reset email',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async resendResetCode(email: string): Promise<void> {
    const user = await this.requireUser(email);
    const now = Date.now();
    if (!user.passwordResetCode || !user.passwordResetCodeExpiresAt) {
      throw new ApiError(
        '🛑 You haven’t requested a reset code yet. Please request a code first.',
        HttpStatus.BAD_REQUEST,
      );
    }
    const sinceLast = user.lastResetCodeSentAt
      ? now - user.lastResetCodeSentAt.getTime()
      : Infinity;
    if (sinceLast < RESEND_COOLDOWN_MS) {
      const wait = Math.ceil((RESEND_COOLDOWN_MS - sinceLast) / 1000);
      throw new ApiError(
        `⏳ Please wait ${wait} seconds before requesting a new code`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (this.recentRequests(user, now).length >= MAX_REQUESTS_PER_WINDOW) {
      throw new ApiError(
        '🛑 You have reached the limit reset code requests, try again later',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const code = await this.storeNewCode(user, now);
    try {
      await this.email.send(
        user.email,
        'Reset your password (Resent Code)',
        `Hello ${user.name}, your new reset code is ${code}. It expires in 10 minutes.`,
      );
    } catch {
      throw new ApiError(
        '🛑 Failed to resend reset email',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * With an email, the code is checked against that account only and wrong guesses are
   * counted (the code is discarded after five). Without one, legacy clients keep the
   * global lookup; the route's strict rate limit bounds guessing.
   */
  async verifyResetCode(code: unknown, email?: string): Promise<void> {
    const hashed = hashCode(String(code));
    const now = Date.now();
    const user = email
      ? await this.users.findByEmail(email)
      : await this.users.findByResetCode(hashed);
    const usable =
      user?.passwordResetCode &&
      user.passwordResetCodeExpiresAt &&
      user.passwordResetCodeExpiresAt.getTime() > now &&
      user.passwordResetAttempts < MAX_VERIFY_ATTEMPTS;
    if (!user || !usable || !user.passwordResetCode) {
      throw new ApiError(INVALID_CODE, HttpStatus.UNAUTHORIZED);
    }
    if (!sameHash(user.passwordResetCode, hashed)) {
      const attempts = user.passwordResetAttempts + 1;
      await this.users.update(
        user.id,
        attempts >= MAX_VERIFY_ATTEMPTS
          ? CLEARED_CODE
          : { passwordResetAttempts: attempts },
      );
      throw new ApiError(INVALID_CODE, HttpStatus.UNAUTHORIZED);
    }
    await this.users.update(user.id, {
      passwordResetCodeVerified: true,
      passwordResetAttempts: 0,
    });
  }

  /** Requires a verified code that has not expired (legacy accepted a verified code forever). */
  async resetPassword(email: string, newPassword: string) {
    const user = await this.requireUser(email);
    const expiresAt = user.passwordResetCodeExpiresAt?.getTime() ?? 0;
    if (!user.passwordResetCodeVerified || expiresAt <= Date.now()) {
      throw new ApiError(
        '🛑 Reset code is not verified',
        HttpStatus.BAD_REQUEST,
      );
    }
    const { accessToken, refreshToken, refreshTokenHash, refreshTokenExpires } =
      await this.tokens.issue(user.id);
    await this.users.update(user.id, {
      ...CLEARED_CODE,
      passwordHash: await this.credentials.hash(newPassword),
      changedPasswordAt: new Date(),
      refreshTokenHash,
      refreshTokenExpires,
    });
    return { accessToken, refreshToken };
  }

  private async requireUser(email: string): Promise<User> {
    const user = await this.users.findByEmail(email);
    if (!user) {
      throw new ApiError(
        `🛑 No user found with this email: ${email}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return user;
  }

  private recentRequests(user: User, now: number): Date[] {
    return user.resetCodeRequests.filter(
      (date) => date.getTime() > now - REQUEST_WINDOW_MS,
    );
  }

  private async storeNewCode(user: User, now: number): Promise<string> {
    const code = randomInt(100_000, 1_000_000).toString();
    await this.users.update(user.id, {
      passwordResetCode: hashCode(code),
      passwordResetCodeExpiresAt: new Date(now + CODE_TTL_MS),
      passwordResetCodeVerified: false,
      passwordResetAttempts: 0,
      lastResetCodeSentAt: new Date(now),
      resetCodeRequests: [...this.recentRequests(user, now), new Date(now)],
    });
    return code;
  }
}
