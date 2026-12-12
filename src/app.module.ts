import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { LegacyValidationPipe } from './common/pipes/legacy-validation.pipe.js';
import { type Env, envSchema } from './config/env.validation.js';
import { ObserveModule } from './observe.js';
import { DatabaseModule } from './shared/database/database.module.js';
import { CustomerModule } from './modules/customer/customer.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { ProductModule } from './modules/product/product.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { PurchaseModule } from './modules/purchase/purchase.module.js';
import { AccountingModule } from './modules/accounting/accounting.module.js';
import { SalesModule } from './modules/sales/sales.module.js';
import { StatsModule } from './modules/stats/stats.module.js';
import { OrganizationModule } from './modules/organization/organization.module.js';
import { EmailModule } from './shared/email/email.module.js';
import { FilesModule } from './shared/files/files.module.js';
import { HealthModule } from './shared/health/health.module.js';
import { RateLimitModule } from './shared/rate-limit/rate-limit.module.js';

@Module({
  imports: [
    // Options are read when this file is imported: start with `--env-file-if-exists=.env` (see package.json).
    ObserveModule.forRoot({
      enabled:
        Boolean(process.env.OBSERVE_APP_KEY) && process.env.NODE_ENV !== 'test',
      appKey: process.env.OBSERVE_APP_KEY ?? '',
      appSecret: process.env.OBSERVE_APP_SECRET ?? '',
      serviceId: 'akhdar-erp-api',
      http: { ignore: ['/health', '/ready'] },
    }),
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    DatabaseModule,
    // Global guards run in import order: rate limiting first (it counts failed sign-ins too),
    // then authentication, then authorization (which denies routes that declare no check).
    RateLimitModule,
    AuthenticationModule.forRoot({}),
    AuthorizationModule.forRoot(),
    HealthModule,
    ScheduleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        cronJobs: config.get('SCHEDULER_ENABLED', { infer: true }),
      }),
    }),
    EmailModule,
    FilesModule,
    IdentityModule,
    OrganizationModule,
    CustomerModule,
    ProductModule,
    InventoryModule,
    PurchaseModule,
    SalesModule,
    AccountingModule,
    StatsModule,
  ],
  controllers: [AppController],
  providers: [
    { provide: APP_PIPE, useClass: LegacyValidationPipe },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
