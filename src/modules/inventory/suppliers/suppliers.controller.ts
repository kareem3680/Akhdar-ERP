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
import { CreateSupplierDto } from './dto/create-supplier.dto.js';
import { UpdateSupplierDto } from './dto/update-supplier.dto.js';
import { SuppliersService } from './suppliers.service.js';

const supplierId = new ObjectIdPipe('Invalid supplier ID format');
const organizationId = new ObjectIdPipe('Invalid organization ID format');

@Controller('suppliers')
@Roles('admin', 'CEO')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Post()
  async create(@CurrentUser() user: User, @Body() body: CreateSupplierDto) {
    return {
      message: 'Supplier created successfully',
      data: await this.suppliers.create(body, user),
    };
  }

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Suppliers fetched successfully',
      ...(await this.suppliers.list(query)),
    };
  }

  @Get('organizations/:organizationId')
  async byOrganization(
    @Param('organizationId', organizationId) organization: string,
    @Query() query: RawQuery,
  ) {
    return {
      message: 'Organization suppliers fetched successfully',
      ...(await this.suppliers.list(query, organization)),
    };
  }

  @Get(':supplierId')
  async get(@Param('supplierId', supplierId) id: string) {
    return {
      message: 'Supplier retrieved successfully',
      data: await this.suppliers.get(id),
    };
  }

  @Patch(':supplierId')
  async update(
    @Param('supplierId', supplierId) id: string,
    @Body() body: UpdateSupplierDto,
  ) {
    return {
      message: 'Supplier updated successfully',
      data: await this.suppliers.update(id, body),
    };
  }

  @Delete(':supplierId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('supplierId', supplierId) id: string): Promise<void> {
    await this.suppliers.delete(id);
  }

  @Patch('soft-delete/:supplierId')
  async softDelete(@Param('supplierId', supplierId) id: string) {
    return {
      message: 'Supplier soft deleted successfully',
      data: await this.suppliers.softDelete(id),
    };
  }

  @Patch(':supplierId/organizations/:organizationId')
  async addOrganization(
    @Param('supplierId', supplierId) supplier: string,
    @Param('organizationId', organizationId) organization: string,
  ) {
    return {
      message: 'Organization added to supplier successfully',
      data: await this.suppliers.addOrganization(supplier, organization),
    };
  }
}
