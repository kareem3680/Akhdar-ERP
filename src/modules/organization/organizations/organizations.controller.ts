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
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import type { User } from '../../identity/users/user.entity.js';
import { CreateOrganizationDto } from './dto/create-organization.dto.js';
import { UpdateOrganizationDto } from './dto/update-organization.dto.js';
import { OrganizationsService } from './organizations.service.js';

const organizationId = new ObjectIdPipe('Invalid Organization ID Format');

@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @Can.Anyone()
  async list(@CurrentUser() user: User, @Query() query: RawQuery) {
    return {
      message: 'Organizations fetched successfully',
      ...(await this.organizations.list(query, user)),
    };
  }

  @Post()
  @Roles('admin', 'employee', 'CEO')
  async create(@Body() body: CreateOrganizationDto) {
    return {
      message: 'Organization created successfully',
      data: await this.organizations.create(body),
    };
  }

  @Get(':id')
  @Can.Anyone()
  async get(
    @CurrentUser() user: User,
    @Param('id', organizationId) id: string,
  ) {
    return {
      message: 'Organization retrieved successfully',
      data: await this.organizations.get(id, user),
    };
  }

  @Patch(':id')
  @Roles('admin', 'employee', 'CEO')
  async update(
    @CurrentUser() user: User,
    @Param('id', organizationId) id: string,
    @Body() body: UpdateOrganizationDto,
  ) {
    return {
      message: 'Organization updated successfully',
      data: await this.organizations.update(id, body, user),
    };
  }

  @Delete(':id')
  @Roles('admin', 'CEO')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentUser() user: User,
    @Param('id', organizationId) id: string,
  ): Promise<void> {
    await this.organizations.delete(id, user);
  }
}
