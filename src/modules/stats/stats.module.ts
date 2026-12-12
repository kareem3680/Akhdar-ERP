import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from '../identity/identity.module.js';
import { StatsSnapshot } from './stats/stats-snapshot.entity.js';
import { StatsController } from './stats/stats.controller.js';
import { StatsRepository } from './stats/stats.repository.js';
import { StatsService } from './stats/stats.service.js';

@Module({
  imports: [IdentityModule, TypeOrmModule.forFeature([StatsSnapshot])],
  controllers: [StatsController],
  providers: [StatsRepository, StatsService],
})
export class StatsModule {}
