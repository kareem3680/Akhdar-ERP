import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { ObserveInstrument } from './observe.js';

const LEVELS: LogLevel[] = [
  'fatal',
  'error',
  'warn',
  'log',
  'debug',
  'verbose',
];

function logLevels(level: string | undefined): LogLevel[] {
  const wanted = level === 'info' || !level ? 'log' : (level as LogLevel);
  const index = LEVELS.indexOf(wanted);
  return LEVELS.slice(0, index === -1 ? 4 : index + 1);
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    instrument: ObserveInstrument,
    logger: new ConsoleLogger({
      json: process.env.NODE_ENV === 'production',
      logLevels: logLevels(process.env.LOG_LEVEL),
      redact: [
        'password',
        'newPassword',
        'currentPassword',
        'authorization',
        'accessToken',
        'refreshToken',
        'resetCode',
      ],
    }),
  });
  configureApp(app);
  app.enableShutdownHooks();

  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  await app.listen(process.env.PORT ?? 8000, '0.0.0.0');
}
await bootstrap();
