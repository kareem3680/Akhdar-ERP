import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  type FieldError,
  LegacyValidationException,
} from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { ImageStorage } from '../../../shared/files/image-storage.js';
import type { UploadedFile } from '../../../shared/files/uploaded-file.js';
import type { CreateInventoryDto } from './dto/create-inventory.dto.js';
import type { UpdateInventoryDto } from './dto/update-inventory.dto.js';
import { InventoriesRepository } from './inventories.repository.js';
import type { Inventory } from './inventory.entity.js';
import { toInventoryResponse } from './inventory.response.js';

/** The folder the legacy upload helper chose for an `avatar` field. */
const AVATAR_FOLDER = 'ERP/users';

const fieldError = (path: string, value: unknown, msg: string): FieldError => ({
  type: 'field',
  value,
  msg,
  path,
  location: 'body',
});

const columns = (dto: CreateInventoryDto | UpdateInventoryDto) => {
  const changes: Partial<Inventory> = Object.fromEntries(
    (
      [
        'name',
        'location',
        'capacity',
        'description',
        'status',
        'contactPhone',
        'avatar',
        'isActive',
      ] as const
    )
      .filter((key) => dto[key] !== undefined)
      .map((key) => [key, dto[key]]),
  );
  if (dto.organizationId !== undefined) {
    changes.organizationId = dto.organizationId.toLowerCase();
  }
  if (dto.managerId !== undefined) {
    changes.managerId = dto.managerId.toLowerCase();
  }
  return changes;
};

@Injectable()
export class InventoriesService {
  private readonly logger = new Logger(InventoriesService.name);

  constructor(
    private readonly inventories: InventoriesRepository,
    private readonly images: ImageStorage,
  ) {}

  async create(dto: CreateInventoryDto, avatar?: UploadedFile) {
    await this.checkReferences(dto);
    const changes = columns(dto);
    if (avatar) changes.avatar = await this.upload(avatar);
    try {
      return toInventoryResponse(await this.inventories.create(changes));
    } catch (error) {
      if (avatar && changes.avatar) await this.images.delete(changes.avatar);
      throw error;
    }
  }

  async list(query: RawQuery) {
    const page = await this.inventories.page(query);
    return {
      data: pickFields(
        page.data.map((inventory) => toInventoryResponse(inventory)),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const inventory = await this.inventories.findWithReferences(id);
    if (!inventory) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return toInventoryResponse(inventory, true);
  }

  async update(id: string, dto: UpdateInventoryDto) {
    const inventory = await this.inventories.findById(id);
    if (!inventory) {
      throw new ApiError(
        `🛑 No inventory found with ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    await this.checkReferences(dto);
    await this.inventories.update(id, columns(dto));
    return toInventoryResponse(
      (await this.inventories.findById(id)) ?? inventory,
    );
  }

  /** An inventory still holding stock is refused (409, global filter). */
  async delete(id: string): Promise<void> {
    if (!(await this.inventories.delete(id))) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
  }

  private async checkReferences(
    dto: CreateInventoryDto | UpdateInventoryDto,
  ): Promise<void> {
    const errors: FieldError[] = [];
    if (
      dto.organizationId !== undefined &&
      !(await this.inventories.organizationExists(
        dto.organizationId.toLowerCase(),
      ))
    ) {
      errors.push(
        fieldError(
          'organizationId',
          dto.organizationId,
          'Organization not found',
        ),
      );
    }
    if (
      dto.managerId !== undefined &&
      !(await this.inventories.userExists(dto.managerId.toLowerCase()))
    ) {
      errors.push(fieldError('managerId', dto.managerId, 'Manager not found'));
    }
    if (errors.length) throw new LegacyValidationException(errors);
  }

  private async upload(file: UploadedFile): Promise<string> {
    try {
      return (await this.images.upload(file, AVATAR_FOLDER)).url;
    } catch (error) {
      this.logger.error('Inventory avatar upload failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ApiError('Upload failed', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }
}
