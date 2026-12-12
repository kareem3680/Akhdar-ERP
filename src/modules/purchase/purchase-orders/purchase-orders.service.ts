import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  type FieldError,
  LegacyValidationException,
} from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import type { User } from '../../identity/users/user.entity.js';
import type { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto.js';
import type { PurchaseOrderLineDto } from './dto/purchase-order-fields.js';
import type { UpdatePurchaseOrderDto } from './dto/update-purchase-order.dto.js';
import type {
  PurchaseOrder,
  PurchaseOrderStatus,
} from './purchase-order.entity.js';
import { toPurchaseOrderResponse } from './purchase-order.response.js';
import {
  byPosition,
  type OrderLine,
  PurchaseOrdersRepository,
  type ReceiveRefusal,
  remainingOf,
} from './purchase-orders.repository.js';

const NOT_FOUND = 'Purchase order not found';

const TRANSITIONS: Record<PurchaseOrderStatus, readonly PurchaseOrderStatus[]> =
  {
    draft: ['approved', 'canceled'],
    approved: ['shipped', 'canceled'],
    shipped: ['delivered', 'canceled'],
    delivered: [],
    canceled: [],
    invoiced: [],
  };

/** The statuses an order can receive goods in. */
export const RECEIVABLE: readonly PurchaseOrderStatus[] = [
  'approved',
  'shipped',
];

const fieldError = (path: string, value: unknown, msg: string): FieldError => ({
  type: 'field',
  value,
  msg,
  path,
  location: 'body',
});

const LIST_RELATIONS = [
  'supplier',
  'organization',
  'products',
  'products.product',
  'createdBy',
];
const STATUS_LIST_RELATIONS = ['supplier', 'organization', 'products'];

type Action = 'access' | 'update' | 'delete' | 'update status' | 'deliver';

const forbidden = (action: Action) =>
  new ApiError(
    action === 'update status'
      ? 'Unauthorized to update this purchase order status'
      : `Unauthorized to ${action} this purchase order`,
    HttpStatus.FORBIDDEN,
  );

function transitionError(from: PurchaseOrderStatus, to: PurchaseOrderStatus) {
  return new ApiError(
    `Cannot transition from ${from} to ${to}`,
    HttpStatus.BAD_REQUEST,
  );
}

function deliveryError(refusal: ReceiveRefusal): ApiError {
  switch (refusal.reason) {
    case 'missing':
      return new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
    case 'status':
      return new ApiError(
        `Cannot deliver order with status: ${refusal.status}`,
        HttpStatus.BAD_REQUEST,
      );
    case 'negative':
      return new ApiError(
        `Delivered quantity for product ${refusal.line.name} cannot be negative`,
        HttpStatus.BAD_REQUEST,
      );
    case 'exceeds':
      return new ApiError(
        `Delivered quantity for product ${refusal.line.name} exceeds remaining quantity. Remaining: ${remainingOf(refusal.line)}, Delivered: ${refusal.units}`,
        HttpStatus.BAD_REQUEST,
      );
    case 'inventory':
      return new ApiError(
        `Product ${refusal.line.name} has no inventory to deliver to`,
        HttpStatus.BAD_REQUEST,
      );
    case 'capacity':
      return capacityError(
        refusal.inventory.name,
        refusal.inventory.capacity,
        refusal.requested,
      );
  }
}

function capacityError(name: string, capacity: number, requested: number) {
  return new ApiError(
    `Inventory ${name} cannot accept this quantity. Available capacity: ${capacity}, Requested: ${requested}`,
    HttpStatus.BAD_REQUEST,
  );
}

@Injectable()
export class PurchaseOrdersService {
  constructor(private readonly orders: PurchaseOrdersRepository) {}

  async create(dto: CreatePurchaseOrderDto, user: User) {
    await this.checkReferences(dto);
    if (user.role !== 'admin') {
      const organizations = await this.orders.organizationIdsOf(user.id);
      if (!organizations.includes(dto.organizationId)) {
        throw new ApiError(
          'Unauthorized to create a purchase order for this organization',
          HttpStatus.FORBIDDEN,
        );
      }
    }
    const lines = await this.lines(dto.products);
    const order = await this.orders.create(
      {
        supplierId: dto.supplierId,
        organizationId: dto.organizationId,
        expectedDeliveryDate: new Date(dto.expectedDeliveryDate),
        currency: dto.currency,
        notes: dto.notes ?? null,
        createdById: user.id,
        totalAmount: lines.reduce((sum, line) => sum + (line.total ?? 0), 0),
      },
      lines,
      new Date(),
    );
    return toPurchaseOrderResponse(order);
  }

  async list(query: RawQuery, user: User, status?: PurchaseOrderStatus) {
    const page = await this.orders.page(query, {
      status,
      organizationIds:
        user.role === 'admin'
          ? undefined
          : await this.orders.organizationIdsOf(user.id),
      relations: status ? STATUS_LIST_RELATIONS : LIST_RELATIONS,
    });
    return {
      results: page.results,
      data: pickFields(
        page.data.map((order) => toPurchaseOrderResponse(order)),
        query.fields,
      ),
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string, user: User) {
    const order = await this.find(id, user, 'access', {
      supplier: true,
      organization: true,
      createdBy: true,
      products: { product: true, inventory: true },
    });
    return toPurchaseOrderResponse(order, true);
  }

  async update(id: string, dto: UpdatePurchaseOrderDto, user: User) {
    await this.checkReferences(dto);
    const current = await this.find(id, user, 'update');
    if (current.status !== 'draft') throw this.notDraft('update', current);

    const changes: Partial<PurchaseOrder> = {};
    if (dto.supplierId !== undefined) changes.supplierId = dto.supplierId;
    if (dto.expectedDeliveryDate !== undefined) {
      changes.expectedDeliveryDate = new Date(dto.expectedDeliveryDate);
    }
    if (dto.notes !== undefined) changes.notes = dto.notes;
    if (dto.status !== undefined && dto.status !== current.status) {
      if (!TRANSITIONS[current.status].includes(dto.status)) {
        throw transitionError(current.status, dto.status);
      }
      changes.status = dto.status;
    }
    let lines: OrderLine[] | undefined;
    if (dto.products) {
      lines = await this.lines(dto.products);
      changes.totalAmount = lines.reduce(
        (sum, line) => sum + (line.total ?? 0),
        0,
      );
    }

    const updated = await this.orders.update(id, changes, lines);
    if (!updated) throw new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
    if (updated === 'not-draft') {
      throw this.notDraft('update', await this.find(id, user, 'update'));
    }
    return toPurchaseOrderResponse(updated);
  }

  async delete(id: string, user: User): Promise<void> {
    const order = await this.find(id, user, 'delete');
    if (order.status !== 'draft' || !(await this.orders.deactivateDraft(id))) {
      throw this.notDraft('delete', await this.find(id, user, 'delete'));
    }
  }

  async changeStatus(id: string, to: PurchaseOrderStatus, user: User) {
    const order = await this.find(id, user, 'update status');
    if (!TRANSITIONS[order.status].includes(to)) {
      throw transitionError(order.status, to);
    }
    if (!(await this.orders.transition(id, order.status, to))) {
      const latest = await this.find(id, user, 'update status');
      throw transitionError(latest.status, to);
    }
    return toPurchaseOrderResponse(await this.find(id, user, 'update status'));
  }

  async deliver(id: string, quantities: (number | null)[], user: User) {
    const order = await this.find(id, user, 'deliver');
    if (!RECEIVABLE.includes(order.status)) {
      throw deliveryError({ reason: 'status', status: order.status });
    }
    const result = await this.orders.receive(
      id,
      byPosition(order.products).map((_, position) => ({
        position,
        units: quantities[position] ?? 0,
      })),
      user.id,
      RECEIVABLE,
    );
    if (!result.ok) throw deliveryError(result);
    return toPurchaseOrderResponse(result.order);
  }

  /** An active order the user may act on: admins any, others their organizations' only. */
  private async find(
    id: string,
    user: User,
    action: Action,
    relations?: Parameters<PurchaseOrdersRepository['findActive']>[1],
  ): Promise<PurchaseOrder> {
    const order = await this.orders.findActive(id, relations);
    if (!order) throw new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
    if (user.role !== 'admin') {
      const organizations = await this.orders.organizationIdsOf(user.id);
      if (!organizations.includes(order.organizationId)) {
        throw forbidden(action);
      }
    }
    return order;
  }

  private notDraft(action: 'update' | 'delete', order: PurchaseOrder) {
    return new ApiError(
      `Cannot ${action} order with status: ${order.status}`,
      HttpStatus.BAD_REQUEST,
    );
  }

  /** The legacy validator's existence checks, as field errors. */
  private async checkReferences(
    dto: Partial<
      Pick<CreatePurchaseOrderDto, 'supplierId' | 'organizationId' | 'products'>
    >,
  ): Promise<void> {
    const errors: FieldError[] = [];
    if (dto.supplierId && !(await this.orders.supplierExists(dto.supplierId))) {
      errors.push(
        fieldError('supplierId', dto.supplierId, 'Supplier not found'),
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
        await this.orders.inventories(lines.map((line) => line.inventoryId))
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
      if (!inventories.has(line.inventoryId)) {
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
   * Each line as stored: the product's name, `quantity × wholesalePrice` less the
   * discount, after the legacy check that no line exceeds its inventory's capacity.
   */
  private async lines(products: PurchaseOrderLineDto[]): Promise<OrderLine[]> {
    const inventories = new Map(
      (
        await this.orders.inventories(products.map((line) => line.inventoryId))
      ).map((inventory) => [inventory.id, inventory]),
    );
    for (const line of products) {
      const inventory = inventories.get(line.inventoryId);
      if (inventory && line.quantity > inventory.capacity) {
        throw capacityError(inventory.name, inventory.capacity, line.quantity);
      }
    }
    const names = new Map(
      (await this.orders.products(products.map((line) => line.productId))).map(
        (product) => [product.id, product.name],
      ),
    );
    return products.map((line) => {
      const discount = line.discount ?? 0;
      const base = line.quantity * line.wholesalePrice;
      return {
        productId: line.productId,
        name: names.get(line.productId) ?? '',
        quantity: line.quantity,
        wholesalePrice: line.wholesalePrice,
        retailPrice: line.retailPrice,
        discount,
        total: base - (base * discount) / 100,
        inventoryId: line.inventoryId,
      };
    });
  }
}
