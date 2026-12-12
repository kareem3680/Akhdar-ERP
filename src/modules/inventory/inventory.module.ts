import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountingModule } from '../accounting/accounting.module.js';
import { TripProduct } from '../accounting/trips/trip-product.entity.js';
import { Trip } from '../accounting/trips/trip.entity.js';
import { IdentityModule } from '../identity/identity.module.js';
import { User } from '../identity/users/user.entity.js';
import { Organization } from '../organization/organizations/organization.entity.js';
import { InventoriesController } from './inventories/inventories.controller.js';
import { InventoriesRepository } from './inventories/inventories.repository.js';
import { InventoriesService } from './inventories/inventories.service.js';
import { Inventory } from './inventories/inventory.entity.js';
import { MobileStock } from './mobile-stocks/mobile-stock.entity.js';
import { MobileStocksController } from './mobile-stocks/mobile-stocks.controller.js';
import { MobileStocksRepository } from './mobile-stocks/mobile-stocks.repository.js';
import { MobileStocksService } from './mobile-stocks/mobile-stocks.service.js';
import { Product } from '../product/products/product.entity.js';
import { StockTransferItem } from './stock-transfers/stock-transfer-item.entity.js';
import { StockTransfer } from './stock-transfers/stock-transfer.entity.js';
import { StockTransfersController } from './stock-transfers/stock-transfers.controller.js';
import { StockTransfersRepository } from './stock-transfers/stock-transfers.repository.js';
import { StockTransfersService } from './stock-transfers/stock-transfers.service.js';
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
    AccountingModule,
    TypeOrmModule.forFeature([
      Inventory,
      MobileStock,
      Product,
      Stock,
      StockTransaction,
      StockTransfer,
      StockTransferItem,
      Trip,
      TripProduct,
      Supplier,
      SupplierOrganization,
      Organization,
      User,
    ]),
  ],
  controllers: [
    InventoriesController,
    MobileStocksController,
    StocksController,
    StockTransfersController,
    SuppliersController,
  ],
  providers: [
    InventoriesRepository,
    InventoriesService,
    MobileStocksRepository,
    MobileStocksService,
    StocksRepository,
    StocksService,
    StockTransfersRepository,
    StockTransfersService,
    SuppliersRepository,
    SuppliersService,
  ],
})
export class InventoryModule {}
