import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from '../identity/identity.module.js';
import { Organization } from '../organization/organizations/organization.entity.js';
import { SupplierOrganization } from './suppliers/supplier-organization.entity.js';
import { Supplier } from './suppliers/supplier.entity.js';
import { SuppliersController } from './suppliers/suppliers.controller.js';
import { SuppliersRepository } from './suppliers/suppliers.repository.js';
import { SuppliersService } from './suppliers/suppliers.service.js';

@Module({
  imports: [
    IdentityModule,
    TypeOrmModule.forFeature([Supplier, SupplierOrganization, Organization]),
  ],
  controllers: [SuppliersController],
  providers: [SuppliersRepository, SuppliersService],
})
export class InventoryModule {}
