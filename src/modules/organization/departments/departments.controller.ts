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
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import type { User } from '../../identity/users/user.entity.js';
import { DepartmentsService } from './departments.service.js';
import { CreateDepartmentDto } from './dto/create-department.dto.js';
import { UpdateDepartmentDto } from './dto/update-department.dto.js';

const departmentId = new ObjectIdPipe('Invalid Department Id Format');

@Controller('departments')
@Roles('CEO', 'admin')
export class DepartmentsController {
  constructor(private readonly departments: DepartmentsService) {}

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Departments fetched successfully',
      ...(await this.departments.list(query)),
    };
  }

  @Post()
  async create(@CurrentUser() user: User, @Body() body: CreateDepartmentDto) {
    return {
      message: 'Department created successfully',
      data: await this.departments.create(body, user),
    };
  }

  @Get('stats/overview')
  async overview() {
    return {
      message: 'Department statistics fetched successfully',
      ...(await this.departments.overview()),
    };
  }

  @Get(':departmentId')
  async get(@Param('departmentId', departmentId) id: string) {
    return {
      message: 'Department retrieved successfully',
      data: await this.departments.get(id),
    };
  }

  @Patch(':departmentId')
  async update(
    @Param('departmentId', departmentId) id: string,
    @Body() body: UpdateDepartmentDto,
  ) {
    return {
      message: 'Department updated successfully',
      data: await this.departments.update(id, body),
    };
  }

  @Delete(':departmentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('departmentId', departmentId) id: string): Promise<void> {
    await this.departments.delete(id);
  }
}
