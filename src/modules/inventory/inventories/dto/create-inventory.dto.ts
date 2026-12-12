import { IsNotEmpty } from 'class-validator';
import type { InventoryStatus } from '../inventory.entity.js';
import { InventoryField } from './inventory-fields.js';

export class CreateInventoryDto {
  @IsNotEmpty({ message: 'Inventory name is required' })
  @InventoryField.name()
  name!: string;

  @IsNotEmpty({ message: 'Location is required' })
  @InventoryField.location()
  location!: string;

  @IsNotEmpty({ message: 'Capacity is required' })
  @InventoryField.capacity()
  capacity!: number;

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

  /** An image URL, used when no `avatar` file is uploaded. */
  @InventoryField.avatar()
  avatar?: string;

  @InventoryField.isActive()
  isActive?: boolean;
}
