import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountingModule } from '../accounting/accounting.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { Inventory } from '../inventory/inventories/inventory.entity.js';
import { StockTransaction } from '../inventory/stocks/stock-transaction.entity.js';
import { Stock } from '../inventory/stocks/stock.entity.js';
import { Supplier } from '../inventory/suppliers/supplier.entity.js';
import { OrganizationMembership } from '../organization/organizations/organization-membership.js';
import { Organization } from '../organization/organizations/organization.entity.js';
import { UserOrganization } from '../organization/organizations/user-organization.entity.js';
import { Product } from '../product/products/product.entity.js';
import { PurchaseInvoicePayment } from './purchase-invoice-payments/purchase-invoice-payment.entity.js';
import { PurchaseInvoicePaymentsController } from './purchase-invoice-payments/purchase-invoice-payments.controller.js';
import { PurchaseInvoicePaymentsRepository } from './purchase-invoice-payments/purchase-invoice-payments.repository.js';
import { PurchaseInvoicePaymentsService } from './purchase-invoice-payments/purchase-invoice-payments.service.js';
import { PurchaseInvoiceItem } from './purchase-invoices/purchase-invoice-item.entity.js';
import { PurchaseInvoice } from './purchase-invoices/purchase-invoice.entity.js';
import { PurchaseInvoicesController } from './purchase-invoices/purchase-invoices.controller.js';
import { PurchaseInvoicesRepository } from './purchase-invoices/purchase-invoices.repository.js';
import { PurchaseInvoicesService } from './purchase-invoices/purchase-invoices.service.js';
import { PurchaseOrderItem } from './purchase-orders/purchase-order-item.entity.js';
import { PurchaseOrder } from './purchase-orders/purchase-order.entity.js';
import { PurchaseOrdersController } from './purchase-orders/purchase-orders.controller.js';
import { PurchaseOrdersRepository } from './purchase-orders/purchase-orders.repository.js';
import { PurchaseOrdersService } from './purchase-orders/purchase-orders.service.js';
import { StockInController } from './stock-in/stock-in.controller.js';
import { StockInService } from './stock-in/stock-in.service.js';

@Module({
  imports: [
    IdentityModule,
    AccountingModule,
    TypeOrmModule.forFeature([
      PurchaseOrder,
      PurchaseInvoice,
      PurchaseInvoiceItem,
      PurchaseInvoicePayment,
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
  controllers: [
    PurchaseInvoicePaymentsController,
    PurchaseInvoicesController,
    PurchaseOrdersController,
    StockInController,
  ],
  providers: [
    OrganizationMembership,
    PurchaseInvoicePaymentsRepository,
    PurchaseInvoicePaymentsService,
    PurchaseInvoicesRepository,
    PurchaseInvoicesService,
    PurchaseOrdersRepository,
    PurchaseOrdersService,
    StockInService,
  ],
})
export class PurchaseModule {}
