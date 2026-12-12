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
import { Representative } from './representatives/representative.entity.js';
import { RepresentativesController } from './representatives/representatives.controller.js';
import { RepresentativesRepository } from './representatives/representatives.repository.js';
import { RepresentativesService } from './representatives/representatives.service.js';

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
      Representative,
    ]),
    IdentityModule,
  ],
  controllers: [
    OrganizationsController,
    DepartmentsController,
    RepresentativesController,
  ],
  providers: [
    OrganizationsRepository,
    OrganizationsService,
    DepartmentsRepository,
    DepartmentsService,
    RepresentativesRepository,
    RepresentativesService,
  ],
})
export class OrganizationModule {}
