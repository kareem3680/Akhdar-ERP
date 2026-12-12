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
import { CreateRepresentativeDto } from './dto/create-representative.dto.js';
import { UpdateRepresentativeDto } from './dto/update-representative.dto.js';
import { RepresentativesService } from './representatives.service.js';

const representativeId = new ObjectIdPipe('Invalid representative ID format');

@Controller('representatives')
@Roles('admin', 'CEO')
export class RepresentativesController {
  constructor(private readonly representatives: RepresentativesService) {}

  @Post()
  async create(@Body() body: CreateRepresentativeDto) {
    return {
      message: 'Representative created successfully',
      data: await this.representatives.create(body),
    };
  }

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Representatives fetched successfully',
      ...(await this.representatives.list(query)),
    };
  }

  @Get('stats')
  async stats() {
    return {
      message: 'Representative statistics fetched successfully',
      data: await this.representatives.stats(),
    };
  }

  @Get(':id')
  async get(@Param('id', representativeId) id: string) {
    return {
      message: 'Representative retrieved successfully',
      data: await this.representatives.get(id),
    };
  }

  @Patch(':id')
  async update(
    @Param('id', representativeId) id: string,
    @Body() body: UpdateRepresentativeDto,
  ) {
    return {
      message: 'Representative updated successfully',
      data: await this.representatives.update(id, body),
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id', representativeId) id: string): Promise<void> {
    await this.representatives.delete(id);
  }
}
