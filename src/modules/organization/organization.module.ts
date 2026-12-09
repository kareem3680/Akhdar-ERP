import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerOrganization } from '../customer/customers/customer-organization.entity.js';
import { Customer } from '../customer/customers/customer.entity.js';
import { IdentityModule } from '../identity/identity.module.js';
import { User } from '../identity/users/user.entity.js';
import { Department } from './departments/department.entity.js';
import { DepartmentsController } from './departments/departments.controller.js';
import { DepartmentsRepository } from './departments/departments.repository.js';
import { DepartmentsService } from './departments/departments.service.js';
import { Employee } from './employees/employee.entity.js';
import { Organization } from './organizations/organization.entity.js';
import { OrganizationsController } from './organizations/organizations.controller.js';
import { OrganizationsRepository } from './organizations/organizations.repository.js';
import { OrganizationsService } from './organizations/organizations.service.js';
import { UserOrganization } from './organizations/user-organization.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Organization,
      UserOrganization,
      User,
      Customer,
      CustomerOrganization,
      Department,
      Employee,
    ]),
    IdentityModule,
  ],
  controllers: [OrganizationsController, DepartmentsController],
  providers: [
    OrganizationsRepository,
    OrganizationsService,
    DepartmentsRepository,
    DepartmentsService,
  ],
})
export class OrganizationModule {}
