import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountingModule } from '../accounting/accounting.module.js';
import { CustomerOrganization } from '../customer/customers/customer-organization.entity.js';
import { Customer } from '../customer/customers/customer.entity.js';
import { IdentityModule } from '../identity/identity.module.js';
import { User } from '../identity/users/user.entity.js';
import { AttendanceController } from './attendance/attendance.controller.js';
import { Attendance } from './attendance/attendance.entity.js';
import { AttendanceRepository } from './attendance/attendance.repository.js';
import { AttendanceScheduler } from './attendance/attendance.scheduler.js';
import { AttendanceService } from './attendance/attendance.service.js';
import { Department } from './departments/department.entity.js';
import { DepartmentsController } from './departments/departments.controller.js';
import { DepartmentsRepository } from './departments/departments.repository.js';
import { DepartmentsService } from './departments/departments.service.js';
import { Employee } from './employees/employee.entity.js';
import { EmployeesController } from './employees/employees.controller.js';
import { EmployeesRepository } from './employees/employees.repository.js';
import { EmployeesService } from './employees/employees.service.js';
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
      Attendance,
    ]),
    IdentityModule,
    AccountingModule,
  ],
  controllers: [
    OrganizationsController,
    DepartmentsController,
    RepresentativesController,
    AttendanceController,
    EmployeesController,
  ],
  providers: [
    OrganizationsRepository,
    OrganizationsService,
    DepartmentsRepository,
    DepartmentsService,
    RepresentativesRepository,
    RepresentativesService,
    AttendanceRepository,
    AttendanceService,
    AttendanceScheduler,
    EmployeesRepository,
    EmployeesService,
  ],
})
export class OrganizationModule {}
