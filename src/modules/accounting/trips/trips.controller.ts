import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import { CompleteTripDto, CreateTripDto, UpdateTripDto } from './trip.dto.js';
import { TripsService } from './trips.service.js';

const tripId = new ObjectIdPipe('Invalid trip ID format');

@Controller('trips')
@Roles('admin', 'CEO')
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  @Post()
  async create(@Body() body: CreateTripDto) {
    return {
      message: 'Trip created successfully',
      data: await this.trips.create(body),
    };
  }

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Trips fetched successfully',
      ...(await this.trips.list(query)),
    };
  }

  @Patch('complete/:id')
  async complete(
    @Param('id', tripId) id: string,
    @Body() body: CompleteTripDto,
  ) {
    return {
      message: 'Trip completed successfully',
      data: await this.trips.complete(id, body.expenseses),
    };
  }

  @Get(':id')
  async get(@Param('id', tripId) id: string) {
    return {
      message: 'Trip retrieved successfully',
      data: await this.trips.get(id),
    };
  }

  @Patch(':id')
  async update(@Param('id', tripId) id: string, @Body() body: UpdateTripDto) {
    return {
      message: 'Trip updated successfully',
      data: await this.trips.update(id, body),
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id', tripId) id: string): Promise<void> {
    await this.trips.delete(id);
  }
}
