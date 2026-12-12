import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '../../identity/auth/roles.policy.js';
import { StatsQueryDto } from './stats-query.dto.js';
import { StatsService } from './stats.service.js';

@Controller('stats')
@Roles('admin', 'CEO')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get()
  async current(@Query() _query: StatsQueryDto) {
    return {
      message: 'Statistics retrieved successfully',
      data: await this.stats.current(),
    };
  }

  @Get('history')
  async history(@Query() query: StatsQueryDto) {
    return {
      message: 'Statistics history retrieved successfully',
      ...(await this.stats.history(query)),
    };
  }
}
