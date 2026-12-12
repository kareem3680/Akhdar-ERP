import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  type FieldError,
  LegacyValidationException,
} from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import type { User } from '../../identity/users/user.entity.js';
import { OrganizationMembership } from '../../organization/organizations/organization-membership.js';
import type { CreateSaleOrderDto } from './dto/create-sale-order.dto.js';
import type { SaleOrderLineDto } from './dto/sale-order-fields.js';
import type { UpdateSaleOrderDto } from './dto/update-sale-order.dto.js';
import type { SaleOrder, SaleOrderStatus } from './sale-order.entity.js';
import { toSaleOrderResponse } from './sale-order.response.js';
import {
  type OrderLine,
  SaleOrdersRepository,
  type StockRefusal,
} from './sale-orders.repository.js';

const NOT_FOUND = 'Sale order not found';

const TRANSITIONS: Record<SaleOrderStatus, readonly SaleOrderStatus[]> = {
  draft: ['approved', 'canceled'],
  pending: ['approved', 'canceled'],
  approved: ['shipped', 'canceled'],
  shipped: ['delivered', 'canceled'],
  delivered: [],
  canceled: [],
  invoiced: [],
};

const CANCELABLE = (Object.keys(TRANSITIONS) as SaleOrderStatus[]).filter(
  (status) => TRANSITIONS[status].includes('canceled'),
);

const fieldError = (path: string, value: unknown, msg: string): FieldError => ({
  type: 'field',
  value,
  msg,
  path,
  location: 'body',
});

const LIST_RELATIONS = [
  'customer',
  'organization',
  'products',
  'products.product',
  'createdBy',
];
const STATUS_LIST_RELATIONS = ['customer', 'organization', 'products'];

type Action = 'access' | 'update' | 'delete' | 'update status';

const forbidden = (action: Action) =>
  new ApiError(
    action === 'update status'
      ? 'Unauthorized to update this sale order status'
      : `Unauthorized to ${action} this sale order`,
    HttpStatus.FORBIDDEN,
  );

function transitionError(from: SaleOrderStatus, to: SaleOrderStatus) {
  return new ApiError(
    `Cannot transition from ${from} to ${to}`,
    HttpStatus.BAD_REQUEST,
  );
}

export function stockNotFound(productId: string, inventoryId: string | null) {
  return new ApiError(
    inventoryId
      ? `Stock not found for product ${productId} in inventory ${inventoryId}`
      : `Stock not found for product ${productId} in any inventory`,
    HttpStatus.NOT_FOUND,
  );
}

export function insufficientStock(
  productId: string,
  available: number,
  requested: number,
) {
  return new ApiError(
    `Insufficient stock for product ${productId}. Available: ${available}, Requested: ${requested}`,
    HttpStatus.BAD_REQUEST,
  );
}

export function capacityError(
  name: string,
  capacity: number,
  requested: number,
) {
  return new ApiError(
    `Inventory ${name} cannot accept this quantity. Available capacity: ${capacity}, Requested: ${requested}`,
    HttpStatus.BAD_REQUEST,
  );
}

@Injectable()
export class SaleOrdersService {
  constructor(
    private readonly orders: SaleOrdersRepository,
    private readonly membership: OrganizationMembership,
  ) {}

  async create(dto: CreateSaleOrderDto, user: User) {
    await this.checkReferences(dto);
    if (!(await this.membership.canAct(user, dto.organizationId))) {
      throw new ApiError(
        'Unauthorized to create a sale order for this organization',
        HttpStatus.FORBIDDEN,
      );
    }
    const lines = await this.lines(dto.products);
    const shippingCost = dto.shippingCost ?? 0;
    const order = await this.orders.create(
      {
        customerId: dto.customerId,
        organizationId: dto.organizationId,
        expectedDeliveryDate: new Date(dto.expectedDeliveryDate),
        currency: dto.currency,
        notes: dto.notes ?? null,
        shippingCost,
        createdById: user.id,
        totalAmount:
          lines.reduce((sum, line) => sum + (line.total ?? 0), 0) +
          shippingCost,
      },
      lines,
      new Date(),
    );
    return toSaleOrderResponse(order);
  }

  async list(query: RawQuery, user: User, status?: SaleOrderStatus) {
    const page = await this.orders.page(query, {
      status,
      organizationIds: (await this.membership.scopeOf(user)) ?? undefined,
      relations: status ? STATUS_LIST_RELATIONS : LIST_RELATIONS,
    });
    return {
      results: page.results,
      data: pickFields(
        page.data.map((order) => toSaleOrderResponse(order)),
        query.fields,
      ),
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string, user: User) {
    const order = await this.find(id, user, 'access', {
      customer: true,
      organization: true,
      createdBy: true,
      products: { product: true, inventory: true },
    });
    return toSaleOrderResponse(order, true);
  }

  async update(id: string, dto: UpdateSaleOrderDto, user: User) {
    await this.checkReferences(dto);
    const current = await this.find(id, user, 'update');
    if (current.status !== 'draft') throw this.notDraft('update', current);

    const changes: Partial<SaleOrder> = {};
    if (dto.customerId !== undefined) changes.customerId = dto.customerId;
    if (dto.expectedDeliveryDate !== undefined) {
      changes.expectedDeliveryDate = new Date(dto.expectedDeliveryDate);
    }
    if (dto.notes !== undefined) changes.notes = dto.notes;
    if (dto.shippingCost !== undefined) changes.shippingCost = dto.shippingCost;
    if (dto.status !== undefined && dto.status !== current.status) {
      if (!TRANSITIONS[current.status].includes(dto.status)) {
        throw transitionError(current.status, dto.status);
      }
      changes.status = dto.status;
    }
    const lines = dto.products ? await this.lines(dto.products) : undefined;

    const updated = await this.orders.update(id, changes, lines);
    if (!updated) throw new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
    if (updated === 'not-draft') {
      throw this.notDraft('update', await this.find(id, user, 'update'));
    }
    return toSaleOrderResponse(updated);
  }

  async delete(id: string, user: User): Promise<void> {
    const order = await this.find(id, user, 'delete');
    if (order.status !== 'draft' || !(await this.orders.deactivateDraft(id))) {
      throw this.notDraft('delete', await this.find(id, user, 'delete'));
    }
  }

  /**
   * Shipping takes the order's stock out of its inventories; canceling puts back
   * whatever of it is out. Other transitions move no stock.
   */
  async changeStatus(id: string, to: SaleOrderStatus, user: User) {
    const order = await this.find(id, user, 'update status');
    if (!TRANSITIONS[order.status].includes(to)) {
      throw transitionError(order.status, to);
    }
    if (to === 'shipped' || to === 'canceled') {
      const result =
        to === 'shipped'
          ? await this.orders.release(id, ['approved'], to, user.id)
          : await this.orders.restore(id, CANCELABLE, to, user.id);
      if (!result.ok) throw this.stockError(result, to);
      return toSaleOrderResponse(result.order);
    }
    if (!(await this.orders.transition(id, order.status, to))) {
      const latest = await this.find(id, user, 'update status');
      throw transitionError(latest.status, to);
    }
    return toSaleOrderResponse(await this.find(id, user, 'update status'));
  }

  /** An active order the user may act on: admins any, others their organizations' only. */
  async find(
    id: string,
    user: User,
    action: Action,
    relations?: Parameters<SaleOrdersRepository['findActive']>[1],
  ): Promise<SaleOrder> {
    const order = await this.orders.findActive(id, relations);
    if (!order) throw new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
    if (!(await this.membership.canAct(user, order.organizationId))) {
      throw forbidden(action);
    }
    return order;
  }

  private stockError(refusal: StockRefusal, to: SaleOrderStatus): ApiError {
    switch (refusal.reason) {
      case 'missing':
        return new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
      case 'status':
        return transitionError(refusal.status, to);
      case 'no-stock':
        return stockNotFound(refusal.productId, refusal.inventoryId);
      case 'insufficient':
        return insufficientStock(
          refusal.productId,
          refusal.available,
          refusal.requested,
        );
      case 'capacity':
        return capacityError(
          refusal.inventory.name,
          refusal.inventory.capacity,
          refusal.requested,
        );
    }
  }

  private notDraft(action: 'update' | 'delete', order: SaleOrder) {
    return new ApiError(
      `Cannot ${action} order with status: ${order.status}`,
      HttpStatus.BAD_REQUEST,
    );
  }

  /** The legacy validator's existence checks, as field errors. */
  private async checkReferences(
    dto: Partial<
      Pick<CreateSaleOrderDto, 'customerId' | 'organizationId' | 'products'>
    >,
  ): Promise<void> {
    const errors: FieldError[] = [];
    if (dto.customerId && !(await this.orders.customerExists(dto.customerId))) {
      errors.push(
        fieldError('customerId', dto.customerId, 'Customer not found'),
      );
    }
    if (
      dto.organizationId &&
      !(await this.orders.organizationExists(dto.organizationId))
    ) {
      errors.push(
        fieldError(
          'organizationId',
          dto.organizationId,
          'Organization not found',
        ),
      );
    }
    const lines = dto.products ?? [];
    const products = new Set(
      (await this.orders.products(lines.map((line) => line.productId))).map(
        ({ id }) => id,
      ),
    );
    const inventories = new Set(
      (
        await this.orders.inventories(
          lines.flatMap((line) => (line.inventoryId ? [line.inventoryId] : [])),
        )
      ).map(({ id }) => id),
    );
    lines.forEach((line, index) => {
      if (!products.has(line.productId)) {
        errors.push(
          fieldError(
            `products[${index}].productId`,
            line.productId,
            'Product not found',
          ),
        );
      }
      if (line.inventoryId && !inventories.has(line.inventoryId)) {
        errors.push(
          fieldError(
            `products[${index}].inventoryId`,
            line.inventoryId,
            'Inventory not found',
          ),
        );
      }
    });
    if (errors.length) throw new LegacyValidationException(errors);
  }

  /**
   * Each line as stored, after the legacy check that its inventory holds enough of the
   * product. A line without an inventory is sold from the inventory holding the most
   * of it. The price is the product's wholesale price;
   * `total = quantity × price − discount% + tax%`.
   */
  private async lines(products: SaleOrderLineDto[]): Promise<OrderLine[]> {
    const ids = products.map((line) => line.productId);
    const catalog = new Map(
      (await this.orders.products(ids)).map((product) => [product.id, product]),
    );
    const stocks = await this.orders.inventoryStocks(ids);
    const located = products.map((line) => ({
      line,
      inventoryId:
        line.inventoryId ??
        stocks.find((stock) => stock.productId === line.productId)
          ?.inventoryId ??
        null,
    }));

    const requested = new Map<string, number>();
    for (const { line, inventoryId } of located) {
      const stock = stocks.find(
        (candidate) =>
          candidate.productId === line.productId &&
          candidate.inventoryId === inventoryId,
      );
      if (!stock) throw stockNotFound(line.productId, inventoryId);
      const total = (requested.get(stock.id) ?? 0) + line.quantity;
      if (total > stock.quantity) {
        throw insufficientStock(line.productId, stock.quantity, total);
      }
      requested.set(stock.id, total);
    }

    return located.map(({ line, inventoryId }) => {
      const product = catalog.get(line.productId);
      const wholesalePrice = Number(product?.wholesalePrice ?? 0);
      const discount = line.discount ?? 0;
      const tax = line.tax ?? 0;
      const base = line.quantity * wholesalePrice;
      const afterDiscount = base - (base * discount) / 100;
      return {
        productId: line.productId,
        name: product?.name ?? '',
        code: product?.code ?? '',
        quantity: line.quantity,
        wholesalePrice,
        retailPrice: line.retailPrice,
        discount,
        tax,
        total: afterDiscount + (afterDiscount * tax) / 100,
        inventoryId,
      };
    });
  }
}
