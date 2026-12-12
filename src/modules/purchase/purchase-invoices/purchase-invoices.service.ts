import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import type { User } from '../../identity/users/user.entity.js';
import { OrganizationMembership } from '../../organization/organizations/organization-membership.js';
import {
  byPosition,
  PurchaseOrdersRepository,
} from '../purchase-orders/purchase-orders.repository.js';
import type { UpdatePurchaseInvoiceDto } from './dto/purchase-invoice.dto.js';
import type { PurchaseInvoiceItem } from './purchase-invoice-item.entity.js';
import type { PurchaseInvoice } from './purchase-invoice.entity.js';
import { toPurchaseInvoiceDocument } from './purchase-invoice.response.js';
import { PurchaseInvoicesRepository } from './purchase-invoices.repository.js';

/** Legacy flat tax on purchase invoices. */
const TAX = 0.14;
const DUE_IN_MS = 30 * 24 * 60 * 60 * 1000;

const ALREADY_INVOICED = '🛑 An invoice already exists for this purchase order';

const notFound = (id: string) =>
  new ApiError(`🛑 No invoice found with ID: ${id}`, HttpStatus.NOT_FOUND);

@Injectable()
export class PurchaseInvoicesService {
  constructor(
    private readonly invoices: PurchaseInvoicesRepository,
    private readonly orders: PurchaseOrdersRepository,
    private readonly membership: OrganizationMembership,
  ) {}

  /**
   * Invoices a delivered order: each line at its net price (after the order's discount)
   * plus 14 % tax, with the product's current retail price, due in 30 days.
   */
  async create(purchaseOrderId: string, notes: string | undefined, user: User) {
    const order = await this.orders.findActive(purchaseOrderId, {
      products: { product: true },
    });
    if (!order) {
      throw new ApiError(
        `🛑 No purchase order found with ID: ${purchaseOrderId}`,
        HttpStatus.NOT_FOUND,
      );
    }
    if (!(await this.membership.canAct(user, order.organizationId))) {
      throw new ApiError(
        'Unauthorized to invoice this purchase order',
        HttpStatus.FORBIDDEN,
      );
    }
    if (order.status !== 'delivered') {
      throw new ApiError(
        '🛑 Cannot generate invoice for undelivered purchase order',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (await this.invoices.existsForOrder(order.id)) {
      throw new ApiError(ALREADY_INVOICED, HttpStatus.CONFLICT);
    }

    const products = byPosition(order.products).map(
      (line, position): Partial<PurchaseInvoiceItem> => {
        const net = line.total ?? line.quantity * line.wholesalePrice;
        return {
          position,
          productId: line.productId,
          code: line.product?.code ?? '',
          deliveredQuantity: line.deliveredQuantity,
          quantity: line.quantity,
          wholesalePrice: line.wholesalePrice,
          retailPrice: line.product?.retailPrice ?? line.retailPrice,
          tax: TAX,
          total: net + net * TAX,
          inventoryId: line.inventoryId,
        };
      },
    );
    try {
      const invoice = await this.invoices.create({
        invoiceNumber: order.invoiceNumber ?? order.id,
        purchaseOrderId: order.id,
        supplierId: order.supplierId,
        organizationId: order.organizationId,
        products: products as PurchaseInvoiceItem[],
        notes: notes || '',
        totalPayment: products.reduce(
          (sum, item) => sum + (item.total ?? 0),
          0,
        ),
        dueDate: new Date(Date.now() + DUE_IN_MS),
      });
      return toPurchaseInvoiceDocument(invoice);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(ALREADY_INVOICED, HttpStatus.CONFLICT);
      }
      throw error;
    }
  }

  async list(query: RawQuery, user: User) {
    const page = await this.invoices.page(
      query,
      await this.membership.scopeOf(user),
    );
    return {
      data: pickFields(
        page.data.map((invoice) => toPurchaseInvoiceDocument(invoice)),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string, user: User) {
    const invoice = await this.find(id, user, {
      supplier: true,
      organization: true,
      purchaseOrder: true,
      products: { product: true },
    });
    return toPurchaseInvoiceDocument(invoice, true);
  }

  async update(id: string, dto: UpdatePurchaseInvoiceDto, user: User) {
    const invoice = await this.find(id, user);
    if (
      invoice.paymentStatus === 'paid' &&
      dto.paymentStatus &&
      dto.paymentStatus !== 'paid'
    ) {
      throw new ApiError(
        '🛑 Cannot change status of paid invoice',
        HttpStatus.BAD_REQUEST,
      );
    }
    const changes: Partial<PurchaseInvoice> = {};
    if (dto.paymentStatus !== undefined)
      changes.paymentStatus = dto.paymentStatus;
    if (dto.status !== undefined) changes.status = dto.status;
    if (dto.dueDate !== undefined) changes.dueDate = new Date(dto.dueDate);
    if (dto.notes !== undefined) changes.notes = dto.notes;
    await this.invoices.update(id, changes);
    return toPurchaseInvoiceDocument(await this.find(id, user));
  }

  async delete(id: string, user: User): Promise<void> {
    const invoice = await this.find(id, user);
    if (invoice.paymentStatus === 'paid') {
      throw new ApiError(
        '🛑 Cannot delete paid invoice',
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.invoices.delete(id);
  }

  /** An invoice of an organization the user may act on (admins: any). */
  async find(
    id: string,
    user: User,
    relations?: Parameters<PurchaseInvoicesRepository['findById']>[1],
  ): Promise<PurchaseInvoice> {
    const invoice = await this.invoices.findById(id, relations);
    if (!invoice) throw notFound(id);
    if (!(await this.membership.canAct(user, invoice.organizationId))) {
      throw new ApiError(
        'Unauthorized to access this purchase invoice',
        HttpStatus.FORBIDDEN,
      );
    }
    return invoice;
  }
}
