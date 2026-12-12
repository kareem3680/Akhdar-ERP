import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from '../identity/identity.module.js';
import { Inventory } from '../inventory/inventories/inventory.entity.js';
import { StockTransaction } from '../inventory/stocks/stock-transaction.entity.js';
import { Stock } from '../inventory/stocks/stock.entity.js';
import { Supplier } from '../inventory/suppliers/supplier.entity.js';
import { Organization } from '../organization/organizations/organization.entity.js';
import { UserOrganization } from '../organization/organizations/user-organization.entity.js';
import { Product } from '../product/products/product.entity.js';
import { PurchaseOrderItem } from './purchase-orders/purchase-order-item.entity.js';
import { PurchaseOrder } from './purchase-orders/purchase-order.entity.js';
import { PurchaseOrdersController } from './purchase-orders/purchase-orders.controller.js';
import { PurchaseOrdersRepository } from './purchase-orders/purchase-orders.repository.js';
import { PurchaseOrdersService } from './purchase-orders/purchase-orders.service.js';

@Module({
  imports: [
    IdentityModule,
    TypeOrmModule.forFeature([
      PurchaseOrder,
      PurchaseOrderItem,
      Supplier,
      Organization,
      UserOrganization,
      Product,
      Inventory,
      Stock,
      StockTransaction,
    ]),
  ],
  controllers: [PurchaseOrdersController],
  providers: [PurchaseOrdersRepository, PurchaseOrdersService],
})
export class PurchaseModule {}
