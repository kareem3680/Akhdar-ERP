import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from '../identity/identity.module.js';
import { User } from '../identity/users/user.entity.js';
import { Organization } from '../organization/organizations/organization.entity.js';
import { InventoriesController } from './inventories/inventories.controller.js';
import { InventoriesRepository } from './inventories/inventories.repository.js';
import { InventoriesService } from './inventories/inventories.service.js';
import { Inventory } from './inventories/inventory.entity.js';
import { MobileStock } from './mobile-stocks/mobile-stock.entity.js';
import { Product } from '../product/products/product.entity.js';
import { StockTransaction } from './stocks/stock-transaction.entity.js';
import { Stock } from './stocks/stock.entity.js';
import { StocksController } from './stocks/stocks.controller.js';
import { StocksRepository } from './stocks/stocks.repository.js';
import { StocksService } from './stocks/stocks.service.js';
import { SupplierOrganization } from './suppliers/supplier-organization.entity.js';
import { Supplier } from './suppliers/supplier.entity.js';
import { SuppliersController } from './suppliers/suppliers.controller.js';
import { SuppliersRepository } from './suppliers/suppliers.repository.js';
import { SuppliersService } from './suppliers/suppliers.service.js';

@Module({
  imports: [
    IdentityModule,
    TypeOrmModule.forFeature([
      Inventory,
      MobileStock,
      Product,
      Stock,
      StockTransaction,
      Supplier,
      SupplierOrganization,
      Organization,
      User,
    ]),
  ],
  controllers: [InventoriesController, StocksController, SuppliersController],
  providers: [
    InventoriesRepository,
    InventoriesService,
    StocksRepository,
    StocksService,
    SuppliersRepository,
    SuppliersService,
  ],
})
export class InventoryModule {}
