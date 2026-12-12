import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from '../identity/identity.module.js';
import { Organization } from '../organization/organizations/organization.entity.js';
import { CustomerOrganization } from './customers/customer-organization.entity.js';
import { Customer } from './customers/customer.entity.js';
import { CustomersController } from './customers/customers.controller.js';
import { CustomersRepository } from './customers/customers.repository.js';
import { CustomersService } from './customers/customers.service.js';

@Module({
  imports: [
    IdentityModule,
    TypeOrmModule.forFeature([Customer, CustomerOrganization, Organization]),
  ],
  controllers: [CustomersController],
  providers: [CustomersRepository, CustomersService],
})
export class CustomerModule {}
