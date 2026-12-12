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
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  FileFieldsInterceptor,
  FileInterceptor,
} from '@nestjs/platform-express';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import type { UploadedFile as File } from '../../../shared/files/uploaded-file.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import type { User } from '../../identity/users/user.entity.js';
import { CreateEmployeeDto } from './dto/create-employee.dto.js';
import { UpdateEmployeeDto } from './dto/update-employee.dto.js';
import {
  AVATAR_UPLOAD,
  DOCUMENT_FIELDS,
  DOCUMENT_UPLOAD,
} from './employee-uploads.js';
import { EmployeesService } from './employees.service.js';

const employeeId = new ObjectIdPipe('Invalid Employee Id Format');
const documentOwnerId = new ObjectIdPipe('Invalid Employee ID format');

@Controller('employees')
@Roles('CEO', 'admin')
export class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Employees fetched successfully',
      ...(await this.employees.list(query)),
    };
  }

  @Post()
  @UseInterceptors(FileInterceptor('avatar', AVATAR_UPLOAD))
  async create(
    @CurrentUser() user: User,
    @Body() body: CreateEmployeeDto,
    @UploadedFile() avatar?: File,
  ) {
    return {
      message: 'Employee created successfully',
      data: await this.employees.create(body, user, avatar),
    };
  }

  @Post('documents/:employeeId')
  @UseInterceptors(FileFieldsInterceptor(DOCUMENT_FIELDS, DOCUMENT_UPLOAD))
  async addDocuments(
    @Param('employeeId', documentOwnerId) id: string,
    @UploadedFiles() files: { documents?: File[] } | undefined,
  ) {
    return {
      message: 'Employee documents uploaded successfully',
      ...(await this.employees.addDocuments(id, files?.documents ?? [])),
    };
  }

  @Delete('documents/:employeeId/:fileId')
  async deleteDocument(
    @Param('employeeId', documentOwnerId) id: string,
    @Param('fileId') fileId: string,
  ) {
    await this.employees.deleteDocument(id, fileId);
    return { message: 'Document deleted successfully' };
  }

  @Get(':employeeId')
  async get(@Param('employeeId', employeeId) id: string) {
    return {
      message: 'Employee retrieved successfully',
      data: await this.employees.get(id),
    };
  }

  @Patch(':employeeId')
  @UseInterceptors(FileInterceptor('avatar', AVATAR_UPLOAD))
  async update(
    @CurrentUser() user: User,
    @Param('employeeId', employeeId) id: string,
    @Body() body: UpdateEmployeeDto,
    @UploadedFile() avatar?: File,
  ) {
    return {
      message: 'Employee updated successfully',
      data: await this.employees.update(id, body, user, avatar),
    };
  }

  @Delete(':employeeId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentUser() user: User,
    @Param('employeeId', employeeId) id: string,
  ): Promise<void> {
    await this.employees.delete(id, user);
  }

  @Patch('activate/:employeeId')
  async activate(
    @CurrentUser() user: User,
    @Param('employeeId', employeeId) id: string,
  ) {
    return {
      message: 'Employee activated successfully',
      data: await this.employees.activate(id, user),
    };
  }
}
