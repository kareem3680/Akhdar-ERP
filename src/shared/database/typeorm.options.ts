import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import type { Env } from '../../config/env.validation.js';
import { SnakeNamingStrategy } from './snake-naming.strategy.js';

type DatabaseEnv = Pick<
  Env,
  | 'NODE_ENV'
  | 'DATABASE_URL'
  | 'DB_HOST'
  | 'DB_PORT'
  | 'DB_USERNAME'
  | 'DB_PASSWORD'
  | 'DB_DATABASE'
  | 'DB_SSL'
  | 'DB_SSL_CA'
  | 'DB_MIGRATIONS_RUN'
>;

// dist/ in the built app; src/ when the tests run the TypeScript sources (Node strips the types).
const root = join(import.meta.dirname, '..', '..');
const extension = import.meta.filename.endsWith('.ts') ? 'ts' : 'js';

export const migrationsGlob = join(
  root,
  'database',
  'migrations',
  `*.${extension}`,
).replaceAll('\\', '/');
export const entitiesGlob = join(
  root,
  'modules',
  '**',
  `*.entity.${extension}`,
).replaceAll('\\', '/');

export function buildDataSourceOptions(env: DatabaseEnv): DataSourceOptions {
  const sslEnabled = env.DB_SSL ?? env.NODE_ENV === 'production';
  const connection = env.DATABASE_URL
    ? { url: env.DATABASE_URL }
    : {
        host: env.DB_HOST,
        port: env.DB_PORT,
        username: env.DB_USERNAME,
        password: env.DB_PASSWORD,
        database: env.DB_DATABASE,
      };

  return {
    type: 'postgres',
    ...connection,
    ssl: sslEnabled
      ? {
          rejectUnauthorized: true,
          ...(env.DB_SSL_CA
            ? { ca: env.DB_SSL_CA.replaceAll('\\n', '\n') }
            : {}),
        }
      : false,
    synchronize: false,
    namingStrategy: new SnakeNamingStrategy(),
    migrations: [migrationsGlob],
    migrationsRun: env.DB_MIGRATIONS_RUN,
    migrationsTableName: 'migrations',
  };
}
