import { compact } from '../../../common/utils/compact.js';
import type { Inventory } from './inventory.entity.js';

/**
 * The legacy `sanitizeInventory` shape; the single read shows the organization and the
 * manager populated. `currentCapacity` is the capacity (legacy subtracted a `usedCapacity`
 * the inventory never had).
 */
export function toInventoryResponse(inventory: Inventory, populated = false) {
  const { organization, manager } = inventory;
  return compact({
    id: inventory.id,
    name: inventory.name,
    avatar: inventory.avatar,
    location: inventory.location,
    capacity: inventory.capacity,
    currentCapacity: inventory.capacity,
    organizationId:
      populated && organization
        ? { _id: organization.id, tradeName: organization.tradeName }
        : inventory.organizationId,
    description: inventory.description,
    status: inventory.status,
    managerId:
      populated && manager
        ? { _id: manager.id, name: manager.name, email: manager.email }
        : inventory.managerId,
    contactPhone: inventory.contactPhone,
    isActive: inventory.isActive,
    createdAt: inventory.createdAt,
    updatedAt: inventory.updatedAt,
  });
}
