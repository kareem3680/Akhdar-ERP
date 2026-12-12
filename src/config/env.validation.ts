import { z } from 'zod';

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined));

/** A jsonwebtoken `expiresIn` string: a count with an optional unit (`15m`, `30d`). */
export const DURATION = /^\d+(ms|s|m|h|d|w|y)?$/;
const DURATION_MESSAGE =
  'Use a number with an optional unit: ms, s, m, h, d, w or y';

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(8000),

    DATABASE_URL: optionalString,
    DB_HOST: z.string().default('localhost'),
    DB_PORT: z.coerce.number().int().positive().default(5432),
    DB_USERNAME: z.string().default('postgres'),
    DB_PASSWORD: z.string().default(''),
    DB_DATABASE: z.string().default('akhdar_erp'),
    DB_SSL: z.stringbool().optional(),
    DB_SSL_CA: optionalString,
    DB_MIGRATIONS_RUN: z.stringbool().default(false),

    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    JWT_ACCESS_EXPIRE: z
      .string()
      .regex(DURATION, DURATION_MESSAGE)
      .default('15m'),
    JWT_REFRESH_EXPIRE: z
      .string()
      .regex(DURATION, DURATION_MESSAGE)
      .default('30d'),

    THROTTLE_TTL: z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60 * 1000),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(250),
    THROTTLE_STRICT_LIMIT: z.coerce.number().int().positive().default(10),
    SCHEDULER_ENABLED: z.stringbool().default(true),
    CLOUDINARY_CLOUD_NAME: optionalString,
    CLOUDINARY_API_KEY: optionalString,
    CLOUDINARY_API_SECRET: optionalString,
    GOOGLE_CLIENT_ID: optionalString,
    GOOGLE_CLIENT_SECRET: optionalString,
    GOOGLE_REFRESH_TOKEN: optionalString,
    GOOGLE_DRIVE_FOLDER_ID: optionalString,
    TRUST_PROXY: z.string().default('1'),

    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'log', 'debug', 'verbose'])
      .default('info'),
    ALLOWED_ORIGINS: optionalString,

    MAIL_TRANSPORT: z.enum(['smtp', 'brevo', 'log']).optional(),
    SMTP_URL: optionalString,
    BREVO_API_KEY: optionalString,
    MAIL_FROM: z.email().optional(),
    MAIL_BRAND_NAME: optionalString,
    // Legacy names, used when the MAIL_* ones are not set.
    EMAIL_FROM: z.email().optional(),
    EMAIL_BRAND_NAME: optionalString,

    OBSERVE_APP_KEY: optionalString,
    OBSERVE_APP_SECRET: optionalString,
  })
  .refine(
    (env) =>
      env.DATABASE_URL || env.DB_PASSWORD || env.NODE_ENV !== 'production',
    {
      message: 'Set DATABASE_URL or DB_PASSWORD in production',
      path: ['DATABASE_URL'],
    },
  );

export type Env = z.infer<typeof envSchema>;
