import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { LegacyValidationException } from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import type { User } from '../../identity/users/user.entity.js';
import { OrganizationMembership } from '../../organization/organizations/organization-membership.js';
import { SaleOrdersRepository } from '../sale-orders/sale-orders.repository.js';
import type {
  CreateSaleInvoiceDto,
  UpdateSaleInvoiceDto,
} from './dto/sale-invoice.dto.js';
import type { SaleInvoice } from './sale-invoice.entity.js';
import { toSaleInvoiceResponse } from './sale-invoice.response.js';
import {
  FLOAT_TOLERANCE,
  type InvoiceRefusal,
  SaleInvoicesRepository,
} from './sale-invoices.repository.js';

const NOT_FOUND = 'Sale invoice not found';

type Action = 'access' | 'update' | 'delete' | 'record payment for';

const orderError = (saleOrderId: string, msg: string) =>
  LegacyValidationException.single('saleOrderId', msg, saleOrderId, 'params');

@Injectable()
export class SaleInvoicesService {
  constructor(
    private readonly invoices: SaleInvoicesRepository,
    private readonly orders: SaleOrdersRepository,
    private readonly membership: OrganizationMembership,
  ) {}

  /** Invoices what the order totals (its lines with discount and tax, and shipping). */
  async create(saleOrderId: string, dto: CreateSaleInvoiceDto, user: User) {
    const order = await this.orders.findActive(saleOrderId);
    if (!order) throw orderError(saleOrderId, 'Sale order not found');
    if (!(await this.membership.canAct(user, order.organizationId))) {
      throw new ApiError(
        'Unauthorized to invoice this sale order',
        HttpStatus.FORBIDDEN,
      );
    }
    const result = await this.invoices.create(
      saleOrderId,
      {
        notes: dto.notes || '',
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        createdById: user.id,
      },
      ['canceled'],
    );
    if (!result.ok) throw this.refusal(result, saleOrderId);
    return toSaleInvoiceResponse(result.invoice);
  }

  async list(query: RawQuery, user: User) {
    const page = await this.invoices.page(
      query,
      await this.membership.scopeOf(user),
    );
    return {
      results: page.results,
      data: pickFields(page.data.map(toSaleInvoiceResponse), query.fields),
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string, user: User) {
    return toSaleInvoiceResponse(
      await this.find(id, user, 'access', {
        customer: true,
        organization: true,
        saleOrder: true,
        products: { product: true },
        createdBy: true,
      }),
    );
  }

  /**
   * Writes the validated fields. A new `amountPaid` also sets what is due and the
   * payment status, as the legacy model meant to.
   */
  async update(id: string, dto: UpdateSaleInvoiceDto, user: User) {
    const invoice = await this.find(id, user, 'update');
    const changes: Partial<SaleInvoice> = {};
    if (dto.paymentStatus !== undefined) {
      changes.paymentStatus = dto.paymentStatus;
    }
    if (dto.notes !== undefined) changes.notes = dto.notes;
    if (dto.dueDate !== undefined) changes.dueDate = new Date(dto.dueDate);
    if (dto.amountPaid !== undefined) {
      if (dto.amountPaid > invoice.totalPayment + FLOAT_TOLERANCE) {
        throw new ApiError(
          'Amount paid cannot exceed total payment',
          HttpStatus.BAD_REQUEST,
        );
      }
      changes.amountPaid = dto.amountPaid;
      changes.amountDue = Math.max(0, invoice.totalPayment - dto.amountPaid);
      changes.paymentStatus =
        dto.amountPaid === 0
          ? 'unpaid'
          : changes.amountDue <= FLOAT_TOLERANCE
            ? 'paid'
            : 'partial';
    }
    await this.invoices.update(id, changes);
    return toSaleInvoiceResponse(await this.find(id, user, 'update'));
  }

  async delete(id: string, user: User): Promise<void> {
    await this.find(id, user, 'delete');
    const result = await this.invoices.delete(id);
    if (!result.ok) throw this.refusal(result, id);
  }

  async pay(id: string, rawAmount: unknown, user: User) {
    await this.find(id, user, 'record payment for');
    const amount =
      typeof rawAmount === 'string' && rawAmount.trim() !== ''
        ? Number(rawAmount)
        : rawAmount;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      throw new ApiError(
        'Payment amount must be positive',
        HttpStatus.BAD_REQUEST,
      );
    }
    const result = await this.invoices.pay(id, amount);
    if (!result.ok) throw this.refusal(result, id);
    return toSaleInvoiceResponse(result.invoice);
  }

  private async find(
    id: string,
    user: User,
    action: Action,
    relations?: Parameters<SaleInvoicesRepository['findActive']>[1],
  ): Promise<SaleInvoice> {
    const invoice = await this.invoices.findActive(id, relations);
    if (!invoice) throw new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
    if (!(await this.membership.canAct(user, invoice.organizationId))) {
      throw new ApiError(
        `Unauthorized to ${action} this invoice`,
        HttpStatus.FORBIDDEN,
      );
    }
    return invoice;
  }

  private refusal(refusal: InvoiceRefusal, id: string) {
    switch (refusal.reason) {
      case 'order-missing':
        return orderError(id, 'Sale order not found');
      case 'invoiced':
        return orderError(id, 'Invoice already exists for this sale order');
      case 'status':
        return new ApiError(
          `Cannot invoice a sale order with status: ${refusal.status}`,
          HttpStatus.BAD_REQUEST,
        );
      case 'missing':
        return new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
      case 'paid':
        return new ApiError(
          'Cannot delete paid invoice',
          HttpStatus.BAD_REQUEST,
        );
      case 'exceeds':
        return new ApiError(
          'Payment amount exceeds amount due',
          HttpStatus.BAD_REQUEST,
        );
    }
  }
}
