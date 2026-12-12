import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { IMAGE_UPLOAD } from '../../../shared/files/image-upload.js';
import type { UploadedFile as File } from '../../../shared/files/uploaded-file.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import { CreateInventoryDto } from './dto/create-inventory.dto.js';
import { UpdateInventoryDto } from './dto/update-inventory.dto.js';
import { InventoriesService } from './inventories.service.js';

const inventoryId = new ObjectIdPipe('Invalid inventory ID format');

@Controller('inventories')
@Roles('admin', 'CEO')
export class InventoriesController {
  constructor(private readonly inventories: InventoriesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('avatar', IMAGE_UPLOAD))
  async create(
    @Body() body: CreateInventoryDto,
    @UploadedFile() avatar?: File,
  ) {
    return {
      message: 'Inventory created successfully',
      data: await this.inventories.create(body, avatar),
    };
  }

  @Get()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Inventories fetched successfully',
      ...(await this.inventories.list(query)),
    };
  }

  @Get(':inventoryId')
  async get(@Param('inventoryId', inventoryId) id: string) {
    return {
      message: 'Inventory retrieved successfully',
      data: await this.inventories.get(id),
    };
  }

  @Patch(':inventoryId')
  async update(
    @Param('inventoryId', inventoryId) id: string,
    @Body() body: UpdateInventoryDto,
  ) {
    return {
      message: 'Inventory updated successfully',
      data: await this.inventories.update(id, body),
    };
  }

  @Delete(':inventoryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('inventoryId', inventoryId) id: string): Promise<void> {
    await this.inventories.delete(id);
  }
}
