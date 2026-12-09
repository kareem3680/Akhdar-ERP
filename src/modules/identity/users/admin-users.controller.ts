import {
  Body,
  Controller,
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
import { Roles } from '../auth/roles.policy.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersService } from './users.service.js';

const userId = new ObjectIdPipe('Invalid User Id Format');

@Controller('adminDashboard')
@Roles('admin')
export class AdminUsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Users fetched successfully',
      ...(await this.users.list(query)),
    };
  }

  @Post()
  async create(@Body() body: CreateUserDto) {
    const data = await this.users.create(body, {
      role: body.role,
      duplicateMessage: '🛑 Email already exists',
    });
    return { message: 'User created successfully', data };
  }

  @Get(':id')
  async get(@Param('id', userId) id: string) {
    return {
      message: 'User retrieved successfully',
      data: await this.users.get(id),
    };
  }

  @Patch(':id')
  async update(@Param('id', userId) id: string, @Body() body: UpdateUserDto) {
    return {
      message: 'User role updated successfully',
      data: await this.users.updateRole(id, body.role),
    };
  }

  @Patch('deactivate/:id')
  @HttpCode(HttpStatus.ACCEPTED)
  async deactivate(@Param('id', userId) id: string) {
    await this.users.setActive(id, false);
    return { message: 'User deactivated successfully' };
  }

  @Patch('activate/:id')
  @HttpCode(HttpStatus.ACCEPTED)
  async activate(@Param('id', userId) id: string) {
    await this.users.setActive(id, true);
    return { message: 'User activated successfully' };
  }
}
