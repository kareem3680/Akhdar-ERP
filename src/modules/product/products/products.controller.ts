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
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { IMAGE_UPLOAD } from '../../../shared/files/image-upload.js';
import type { UploadedFile } from '../../../shared/files/uploaded-file.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductsService } from './products.service.js';

const productId = new ObjectIdPipe('Invalid Product ID Format');
const categoryId = new ObjectIdPipe('Invalid Category ID Format');
/** Legacy `arrayUpload('img', 5)`. */
const images = () => UseInterceptors(FilesInterceptor('img', 5, IMAGE_UPLOAD));

@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @Can.Anyone()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Products fetched successfully',
      ...(await this.products.list(query)),
    };
  }

  @Get(':categoryId/products')
  @Can.Anyone()
  async byCategory(@Param('categoryId', categoryId) id: string) {
    const data = await this.products.byCategory(id);
    return {
      message: 'Products by category fetched successfully',
      results: data.length,
      data,
    };
  }

  @Post()
  @Roles('admin')
  @images()
  async create(
    @Body() body: CreateProductDto,
    @UploadedFiles() files: UploadedFile[] | undefined,
  ) {
    return {
      message: 'Product created successfully',
      data: await this.products.create(body, files ?? []),
    };
  }

  @Get(':id')
  @Public()
  async get(@Param('id', productId) id: string) {
    return {
      message: 'Product retrieved successfully',
      data: await this.products.get(id),
    };
  }

  @Patch(':id')
  @Roles('admin')
  @images()
  async update(
    @Param('id', productId) id: string,
    @Body() body: UpdateProductDto,
    @UploadedFiles() files: UploadedFile[] | undefined,
  ) {
    return {
      message: 'Product updated successfully',
      data: await this.products.update(id, body, files ?? []),
    };
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id', productId) id: string): Promise<void> {
    await this.products.delete(id);
  }
}
