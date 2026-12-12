import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { JournalPoster } from '../../accounting/journal-entries/journal-poster.js';
import type { User } from '../../identity/users/user.entity.js';
import { OrganizationMembership } from '../../organization/organizations/organization-membership.js';
import type { SaleOrderStatus } from '../sale-orders/sale-order.entity.js';
import { toSaleOrderResponse } from '../sale-orders/sale-order.response.js';
import {
  SaleOrdersRepository,
  type StockRefusal,
} from '../sale-orders/sale-orders.repository.js';

/** Legacy stock-out accepted any order not yet delivered; canceled orders are now refused too. */
const STOCK_OUT_FROM: readonly SaleOrderStatus[] = [
  'draft',
  'pending',
  'approved',
  'shipped',
  'invoiced',
];

/**
 * Legacy stock-out: the order's goods leave their inventories (unless shipping already
 * took them) and the order is delivered, with the sales entry posted for its total.
 */
@Injectable()
export class StockOutService {
  constructor(
    private readonly orders: SaleOrdersRepository,
    private readonly journal: JournalPoster,
    private readonly membership: OrganizationMembership,
  ) {}

  async stockOut(orderId: string, user: User) {
    const order = await this.orders.findActive(orderId);
    if (!order) throw this.notFound(orderId);
    if (!(await this.membership.canAct(user, order.organizationId))) {
      throw new ApiError(
        'Unauthorized to deliver this sale order',
        HttpStatus.FORBIDDEN,
      );
    }
    const result = await this.orders.release(
      orderId,
      STOCK_OUT_FROM,
      'delivered',
      user.id,
    );
    if (!result.ok) throw this.refusal(result, orderId);

    const amount = result.order.totalAmount ?? 0;
    await this.journal.post('sales', [
      {
        account: 'sales-revenue',
        description: `Records income earned ${amount} from selling goods`,
        debit: 0,
        credit: amount,
      },
      {
        account: 'cash/bank',
        description: `Tracks money ${amount} owed by customers for credit sales`,
        debit: amount,
        credit: 0,
      },
    ]);
    return toSaleOrderResponse(result.order);
  }

  private notFound(orderId: string) {
    return new ApiError(
      `🛑 No sale order found with ID: ${orderId}`,
      HttpStatus.NOT_FOUND,
    );
  }

  private refusal(refusal: StockRefusal, orderId: string): ApiError {
    switch (refusal.reason) {
      case 'missing':
        return this.notFound(orderId);
      case 'status':
        return refusal.status === 'delivered'
          ? new ApiError(
              '🛑 Sale order has already been delivered',
              HttpStatus.BAD_REQUEST,
            )
          : new ApiError(
              `🛑 Cannot stock out a sale order with status: ${refusal.status}`,
              HttpStatus.BAD_REQUEST,
            );
      case 'no-stock':
        return new ApiError(
          `🛑 Stock not found for product: ${refusal.productId}`,
          HttpStatus.NOT_FOUND,
        );
      case 'insufficient':
        return new ApiError(
          `🛑 Insufficient stock for product: ${refusal.productId}`,
          HttpStatus.BAD_REQUEST,
        );
      case 'capacity':
        return new ApiError(
          `Inventory ${refusal.inventory.name} cannot accept this quantity. Available capacity: ${refusal.inventory.capacity}, Requested: ${refusal.requested}`,
          HttpStatus.BAD_REQUEST,
        );
    }
  }
}
