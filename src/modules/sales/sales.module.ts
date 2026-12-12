import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Customer } from '../customer/customers/customer.entity.js';
import { IdentityModule } from '../identity/identity.module.js';
import { Inventory } from '../inventory/inventories/inventory.entity.js';
import { StockTransaction } from '../inventory/stocks/stock-transaction.entity.js';
import { Stock } from '../inventory/stocks/stock.entity.js';
import { OrganizationMembership } from '../organization/organizations/organization-membership.js';
import { Organization } from '../organization/organizations/organization.entity.js';
import { UserOrganization } from '../organization/organizations/user-organization.entity.js';
import { Product } from '../product/products/product.entity.js';
import { SaleOrderItem } from './sale-orders/sale-order-item.entity.js';
import { SaleOrder } from './sale-orders/sale-order.entity.js';
import { SaleOrdersController } from './sale-orders/sale-orders.controller.js';
import { SaleOrdersRepository } from './sale-orders/sale-orders.repository.js';
import { SaleOrdersService } from './sale-orders/sale-orders.service.js';

@Module({
  imports: [
    IdentityModule,
    TypeOrmModule.forFeature([
      SaleOrder,
      SaleOrderItem,
      Customer,
      Organization,
      UserOrganization,
      Product,
      Inventory,
      Stock,
      StockTransaction,
    ]),
  ],
  controllers: [SaleOrdersController],
  providers: [OrganizationMembership, SaleOrdersRepository, SaleOrdersService],
})
export class SalesModule {}
