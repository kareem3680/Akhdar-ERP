import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountingModule } from '../accounting/accounting.module.js';
import { Trip } from '../accounting/trips/trip.entity.js';
import { Customer } from '../customer/customers/customer.entity.js';
import { IdentityModule } from '../identity/identity.module.js';
import { Inventory } from '../inventory/inventories/inventory.entity.js';
import { StockTransaction } from '../inventory/stocks/stock-transaction.entity.js';
import { Stock } from '../inventory/stocks/stock.entity.js';
import { OrganizationMembership } from '../organization/organizations/organization-membership.js';
import { Organization } from '../organization/organizations/organization.entity.js';
import { UserOrganization } from '../organization/organizations/user-organization.entity.js';
import { Product } from '../product/products/product.entity.js';
import { SaleInvoiceItem } from './sale-invoices/sale-invoice-item.entity.js';
import { SaleInvoice } from './sale-invoices/sale-invoice.entity.js';
import { SaleInvoicesController } from './sale-invoices/sale-invoices.controller.js';
import { SaleInvoicesRepository } from './sale-invoices/sale-invoices.repository.js';
import { SaleInvoicesService } from './sale-invoices/sale-invoices.service.js';
import { SaleOrderInTripGood } from './sale-orders-in-trip/sale-order-in-trip-good.entity.js';
import { SaleOrderInTrip } from './sale-orders-in-trip/sale-order-in-trip.entity.js';
import { SaleOrdersInTripController } from './sale-orders-in-trip/sale-orders-in-trip.controller.js';
import { SaleOrdersInTripRepository } from './sale-orders-in-trip/sale-orders-in-trip.repository.js';
import { SaleOrdersInTripService } from './sale-orders-in-trip/sale-orders-in-trip.service.js';
import { SaleOrderItem } from './sale-orders/sale-order-item.entity.js';
import { SaleOrder } from './sale-orders/sale-order.entity.js';
import { SaleOrdersController } from './sale-orders/sale-orders.controller.js';
import { SaleOrdersRepository } from './sale-orders/sale-orders.repository.js';
import { SaleOrdersService } from './sale-orders/sale-orders.service.js';
import { StockOutController } from './stock-out/stock-out.controller.js';
import { StockOutService } from './stock-out/stock-out.service.js';

@Module({
  imports: [
    IdentityModule,
    AccountingModule,
    TypeOrmModule.forFeature([
      SaleOrder,
      SaleOrderItem,
      SaleInvoice,
      SaleInvoiceItem,
      SaleOrderInTrip,
      SaleOrderInTripGood,
      Trip,
      Customer,
      Organization,
      UserOrganization,
      Product,
      Inventory,
      Stock,
      StockTransaction,
    ]),
  ],
  controllers: [
    SaleInvoicesController,
    SaleOrdersController,
    SaleOrdersInTripController,
    StockOutController,
  ],
  providers: [
    OrganizationMembership,
    SaleInvoicesRepository,
    SaleInvoicesService,
    SaleOrdersRepository,
    SaleOrdersService,
    SaleOrdersInTripRepository,
    SaleOrdersInTripService,
    StockOutService,
  ],
})
export class SalesModule {}
