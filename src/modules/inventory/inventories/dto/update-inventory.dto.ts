import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import type { InventoryStatus } from '../inventory.entity.js';
import { InventoryField } from './inventory-fields.js';

/** Legacy update: the route validated four fields, the schema the rest on save. */
export class UpdateInventoryDto {
  @OptionalField()
  @InventoryField.name()
  name?: string;

  @OptionalField()
  @InventoryField.location()
  location?: string;

  @OptionalField()
  @InventoryField.capacity()
  capacity?: number;

  @InventoryField.organizationId()
  organizationId?: string;

  @InventoryField.description()
  description?: string;

  @InventoryField.status()
  status?: InventoryStatus;

  @InventoryField.managerId()
  managerId?: string;

  @InventoryField.contactPhone()
  contactPhone?: string;

  @InventoryField.avatar()
  avatar?: string;

  @InventoryField.isActive()
  isActive?: boolean;
}
