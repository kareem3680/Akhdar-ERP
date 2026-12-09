import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Env } from '../../../config/env.validation.js';

const SECONDS_PER_UNIT: Record<string, number> = {
  ms: 0.001,
  s: 1,
  m: 60,
  h: 3600,
  d: 86_400,
  w: 604_800,
  y: 31_557_600,
};

function toSeconds(duration: string): number {
  const match = /^(\d+)(ms|s|m|h|d|w|y)?$/.exec(duration);
  if (!match?.[1]) throw new Error(`Invalid token lifetime: ${duration}`);
  return Math.floor(
    Number(match[1]) * (SECONDS_PER_UNIT[match[2] ?? 's'] ?? 1),
  );
}

/** Legacy claims: `{ userId }`; refresh tokens add `type` so they cannot act as access tokens. */
export interface TokenClaims {
  userId: unknown;
  type?: unknown;
  iat: number;
  exp: number;
}

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  refreshTokenHash: string;
  refreshTokenExpires: Date;
}

@Injectable()
export class AuthTokensService {
  private readonly accessTtl: number;
  private readonly refreshTtl: number;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService<Env, true>,
  ) {
    this.accessTtl = toSeconds(
      config.get('JWT_ACCESS_EXPIRE', { infer: true }),
    );
    this.refreshTtl = toSeconds(
      config.get('JWT_REFRESH_EXPIRE', { infer: true }),
    );
  }

  signAccessToken(userId: string): Promise<string> {
    return this.jwt.signAsync({ userId }, { expiresIn: this.accessTtl });
  }

  async issue(userId: string): Promise<IssuedTokens> {
    const refreshToken = await this.jwt.signAsync(
      { userId, type: 'refresh' },
      { expiresIn: this.refreshTtl, jwtid: randomUUID() },
    );
    return {
      accessToken: await this.signAccessToken(userId),
      refreshToken,
      refreshTokenHash: AuthTokensService.hash(refreshToken),
      refreshTokenExpires: new Date(Date.now() + this.refreshTtl * 1000),
    };
  }

  /** Signature and expiry (HS256); throws jsonwebtoken's errors. */
  verify(token: string): Promise<TokenClaims> {
    return this.jwt.verifyAsync<TokenClaims>(token);
  }

  static hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  static matches(token: string, storedHash: string | null): boolean {
    if (!storedHash) return false;
    const actual = Buffer.from(AuthTokensService.hash(token), 'hex');
    const expected = Buffer.from(storedHash, 'hex');
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  }
}
