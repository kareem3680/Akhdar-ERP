import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { JournalPoster } from '../../accounting/journal-entries/journal-poster.js';
import type { User } from '../../identity/users/user.entity.js';
import { OrganizationMembership } from '../../organization/organizations/organization-membership.js';
import { toStockResponse } from '../../inventory/stocks/stock.response.js';
import type { PurchaseOrderItem } from '../purchase-orders/purchase-order-item.entity.js';
import { toPurchaseOrderResponse } from '../purchase-orders/purchase-order.response.js';
import {
  byPosition,
  PurchaseOrdersRepository,
  type Receipt,
  type ReceiveRefusal,
  remainingOf,
} from '../purchase-orders/purchase-orders.repository.js';
import { RECEIVABLE } from '../purchase-orders/purchase-orders.service.js';
import type { StockInDto } from './stock-in.dto.js';

const exceeds = (name: string, remaining: number, received: number) =>
  new ApiError(
    `🛑 Received quantity for product ${name} exceeds remaining quantity. Remaining: ${remaining}, Received: ${received}`,
    HttpStatus.BAD_REQUEST,
  );

function statusError(status: string): ApiError {
  return status === 'delivered'
    ? new ApiError(
        '🛑 Purchase order is already delivered',
        HttpStatus.BAD_REQUEST,
      )
    : new ApiError(
        `🛑 Cannot stock in a purchase order with status: ${status}`,
        HttpStatus.BAD_REQUEST,
      );
}

/**
 * Legacy stock-in: goods received against a purchase order into the inventories the
 * request names. It now counts against the order's lines like a delivery does, and
 * posts the purchase entry for the value received.
 */
@Injectable()
export class StockInService {
  constructor(
    private readonly orders: PurchaseOrdersRepository,
    private readonly journal: JournalPoster,
    private readonly membership: OrganizationMembership,
  ) {}

  async stockIn(orderId: string, dto: StockInDto, user: User) {
    const notFound = new ApiError(
      `🛑 No purchase order found with ID: ${orderId}`,
      HttpStatus.NOT_FOUND,
    );
    const order = await this.orders.findActive(orderId);
    if (!order) throw notFound;
    if (!(await this.membership.canAct(user, order.organizationId))) {
      throw new ApiError(
        'Unauthorized to deliver this purchase order',
        HttpStatus.FORBIDDEN,
      );
    }
    if (!RECEIVABLE.includes(order.status)) throw statusError(order.status);

    const receipts = this.allocate(byPosition(order.products), dto);
    const result = await this.orders.receive(
      orderId,
      receipts,
      user.id,
      RECEIVABLE,
    );
    if (!result.ok) throw this.refusal(result, notFound);

    const value = result.received.reduce(
      (sum, { line, units }) =>
        sum +
        (line.quantity > 0 ? ((line.total ?? 0) / line.quantity) * units : 0),
      0,
    );
    if (value > 0) {
      await this.journal.post('purchases', [
        {
          account: 'purchases-expense',
          description: `Records purchases made ${value} for stocking inventory`,
          debit: value,
          credit: 0,
        },
        {
          account: 'supplier (AP)',
          description: `Tracks cash paid ${value} for purchasing inventory stock`,
          debit: 0,
          credit: value,
        },
      ]);
    }

    return {
      purchaseOrder: toPurchaseOrderResponse(result.order),
      stocks: result.stocks.map((stock) => toStockResponse(stock)),
    };
  }

  /** Spreads each received product over the order's lines for it that still await units. */
  private allocate(lines: PurchaseOrderItem[], dto: StockInDto): Receipt[] {
    const remaining = new Map(lines.map((line) => [line, remainingOf(line)]));
    const requested = new Map<string, number>();
    const receipts: Receipt[] = [];
    for (const item of dto.products) {
      const { inventoryId, productId, deliveredQuantity } = item;
      if (!inventoryId || !productId || !deliveredQuantity) {
        throw new ApiError(
          '🛑 inventoryId, productId and deliveredQuantity are required',
          HttpStatus.BAD_REQUEST,
        );
      }
      const candidates = lines.filter((line) => line.productId === productId);
      const first = candidates[0];
      if (!first) {
        throw new ApiError(
          `🛑 Product ${productId} is not on this purchase order`,
          HttpStatus.BAD_REQUEST,
        );
      }
      requested.set(
        productId,
        (requested.get(productId) ?? 0) + deliveredQuantity,
      );
      let left = deliveredQuantity;
      for (const line of candidates) {
        const units = Math.min(left, remaining.get(line) ?? 0);
        if (units <= 0) continue;
        receipts.push({ position: lines.indexOf(line), units, inventoryId });
        remaining.set(line, (remaining.get(line) ?? 0) - units);
        left -= units;
      }
      if (left > 0) {
        const open = candidates.reduce(
          (sum, line) => sum + remainingOf(line),
          0,
        );
        throw exceeds(first.name, open, requested.get(productId) ?? 0);
      }
    }
    return receipts;
  }

  private refusal(refusal: ReceiveRefusal, notFound: ApiError): ApiError {
    switch (refusal.reason) {
      case 'missing':
        return notFound;
      case 'status':
        return statusError(refusal.status);
      case 'negative':
      case 'exceeds':
        return exceeds(
          refusal.line.name,
          remainingOf(refusal.line),
          refusal.units,
        );
      case 'inventory':
        return new ApiError(
          `🛑 No inventory found with ID: ${refusal.inventoryId}`,
          HttpStatus.NOT_FOUND,
        );
      case 'capacity':
        return new ApiError(
          `🛑 Insufficient inventory capacity. Available: ${refusal.inventory.capacity}`,
          HttpStatus.BAD_REQUEST,
        );
    }
  }
}
