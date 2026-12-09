import { RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import helmet from 'helmet';
import { requestIdMiddleware } from './common/middleware/request-id.middleware.js';
import { sanitizeInputMiddleware } from './common/middleware/sanitize-input.middleware.js';
import type { Env } from './config/env.validation.js';

export const API_PREFIX = 'api/v1';

function trustProxy(value: string): boolean | number | string {
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

/** Everything main.ts sets on the app, shared with the e2e tests (create the app with `bodyParser: false`). */
export function configureApp(
  app: NestExpressApplication,
): NestExpressApplication {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  app.set(
    'trust proxy',
    trustProxy(config.get('TRUST_PROXY', { infer: true })),
  );
  app.useBodyParser('json', { limit: '350kb' });
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(compression());
  app.use(sanitizeInputMiddleware);

  const origins = config.get('ALLOWED_ORIGINS', { infer: true });
  app.enableCors({
    origin: origins ? origins.split(',').map((origin) => origin.trim()) : '*',
  });

  app.setGlobalPrefix(API_PREFIX, {
    exclude: [
      { path: '/', method: RequestMethod.GET },
      { path: 'health', method: RequestMethod.GET },
      { path: 'ready', method: RequestMethod.GET },
    ],
  });

  return app;
}
