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
import { Can } from '@nestjs/authorization';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import { CustomersService } from './customers.service.js';
import { CreateCustomerDto } from './dto/create-customer.dto.js';
import { UpdateCustomerDto } from './dto/update-customer.dto.js';

const customerId = new ObjectIdPipe('Invalid Customer ID Format');
const organizationId = new ObjectIdPipe('Invalid Organization ID Format');
/** The organization of the nested routes; absent on `/customers`. */
const parentOrganization = new ObjectIdPipe('Invalid Organization ID Format', {
  optional: true,
});

/**
 * Legacy customer router, mounted at `/customers` and, with merged params, at
 * `/organizations/:organizationId/customers`. Only list and create use the parent
 * organization; on the organization link routes the inner `:organizationId` wins.
 */
@Controller(['customers', 'organizations/:organizationId/customers'])
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @Can.Anyone()
  async list(
    @Query() query: RawQuery,
    @Param('organizationId', parentOrganization) organization?: string,
  ) {
    return {
      message: 'Customers fetched successfully',
      ...(await this.customers.list(query, organization)),
    };
  }

  @Post()
  @Roles('admin', 'employee')
  async create(
    @Body() body: CreateCustomerDto,
    @Param('organizationId', parentOrganization) organization?: string,
  ) {
    return {
      message: 'Customer created successfully',
      data: await this.customers.create(body, organization),
    };
  }

  @Get(':id')
  @Can.Anyone()
  async get(@Param('id', customerId) id: string) {
    return {
      message: 'Customer retrieved successfully',
      data: await this.customers.get(id),
    };
  }

  @Patch(':id')
  @Roles('admin', 'employee')
  async update(
    @Param('id', customerId) id: string,
    @Body() body: UpdateCustomerDto,
  ) {
    return {
      message: 'Customer updated successfully',
      data: await this.customers.update(id, body),
    };
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id', customerId) id: string): Promise<void> {
    await this.customers.delete(id);
  }

  @Patch('soft-delete/:id')
  @Roles('admin', 'employee')
  async softDelete(@Param('id', customerId) id: string) {
    return {
      message: 'Customer soft deleted successfully',
      data: await this.customers.softDelete(id),
    };
  }

  @Patch(':customerId/organizations/:organizationId')
  @Roles('admin', 'employee')
  async addOrganization(
    @Param('customerId', customerId) customer: string,
    @Param('organizationId', organizationId) organization: string,
  ) {
    return {
      message: 'Organization added to customer successfully',
      data: await this.customers.addOrganization(customer, organization),
    };
  }

  @Delete(':customerId/organizations/:organizationId')
  @Roles('admin', 'employee')
  async removeOrganization(
    @Param('customerId', customerId) customer: string,
    @Param('organizationId', organizationId) organization: string,
  ) {
    return {
      message: 'Organization removed from customer successfully',
      data: await this.customers.removeOrganization(customer, organization),
    };
  }
}
