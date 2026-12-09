import { Allow } from 'class-validator';

/** Unvalidated in legacy: a missing or malformed token is a 401, not a 400. */
export class RefreshTokenDto {
  @Allow()
  refreshToken?: unknown;
}
