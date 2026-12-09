import { type ExecutionContext, Module, SetMetadata } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Env } from '../../config/env.validation.js';

const STRICT_THROTTLE = 'rateLimit:strict';

/**
 * Tighter per-IP limit for credential and reset-code routes (guessing a 6-digit
 * reset code or a password), on top of the app-wide limit.
 */
export const StrictThrottle = () => SetMetadata(STRICT_THROTTLE, true);

function isStrict(context: ExecutionContext): boolean {
  return Reflect.getMetadata(STRICT_THROTTLE, context.getHandler()) === true;
}

/**
 * `default` keeps the legacy budget: THROTTLE_LIMIT requests per THROTTLE_TTL per IP,
 * shared by every route (express-rate-limit was mounted on "/"). `strict` counts per
 * route and IP, only on routes marked @StrictThrottle().
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        throttlers: [
          {
            name: 'default',
            ttl: config.get('THROTTLE_TTL', { infer: true }),
            limit: config.get('THROTTLE_LIMIT', { infer: true }),
          },
          {
            name: 'strict',
            ttl: 15 * 60 * 1000,
            limit: config.get('THROTTLE_STRICT_LIMIT', { infer: true }),
            skipIf: (context) => !isStrict(context),
          },
        ],
        generateKey: (context, tracker, name) =>
          name === 'default'
            ? `default:${tracker}`
            : `${name}:${context.getClass().name}.${context.getHandler().name}:${tracker}`,
        errorMessage:
          '🛑 Too many requests from this IP, please try again later.',
      }),
    }),
  ],
  providers: [
    ThrottlerGuard,
    { provide: APP_GUARD, useExisting: ThrottlerGuard },
  ],
})
export class RateLimitModule {}
