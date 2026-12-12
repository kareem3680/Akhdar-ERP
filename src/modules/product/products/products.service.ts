import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { LegacyValidationException } from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import { ImageStorage } from '../../../shared/files/image-storage.js';
import type { UploadedFile } from '../../../shared/files/uploaded-file.js';
import type { CreateProductDto } from './dto/create-product.dto.js';
import type { UpdateProductDto } from './dto/update-product.dto.js';
import type { Product } from './product.entity.js';
import { toProductResponse } from './product.response.js';
import { ProductsRepository } from './products.repository.js';

const IMAGE_FOLDER = 'ERP/products';
const PRODUCT_NOT_FOUND = 'Product not found';
const CODE_EXISTS = 'Product code already exists';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    private readonly products: ProductsRepository,
    private readonly images: ImageStorage,
  ) {}

  async create(dto: CreateProductDto, files: UploadedFile[]) {
    const categoryId = dto.category.toLowerCase();
    await this.checkCategory(categoryId, dto.category);
    if (await this.products.codeTaken(dto.code)) {
      throw new ApiError(CODE_EXISTS, HttpStatus.BAD_REQUEST);
    }
    const uploaded = await this.upload(files);
    const unit = dto.unit ?? 0;
    try {
      const product = await this.products.create({
        name: dto.name,
        code: dto.code,
        wholesalePrice: dto.wholesalePrice,
        retailPrice: dto.retailPrice,
        tax: dto.tax,
        description: dto.description ?? null,
        categoryId,
        unit,
        img: uploaded.length > 0 ? uploaded : (dto.img ?? []),
        total: unit * dto.wholesalePrice,
      });
      return toProductResponse(product);
    } catch (error) {
      await this.discard(uploaded);
      throw this.duplicate(error);
    }
  }

  async list(query: RawQuery) {
    const page = await this.products.page(query);
    return {
      results: page.results,
      data: pickFields(page.data.map(toProductResponse), query.fields),
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const product = await this.products.findWithCategory(id);
    if (!product) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return toProductResponse(product);
  }

  async update(id: string, dto: UpdateProductDto, files: UploadedFile[]) {
    const categoryId = dto.category?.toLowerCase();
    if (categoryId) await this.checkCategory(categoryId, dto.category);
    if (
      dto.code !== undefined &&
      (await this.products.codeTaken(dto.code, id))
    ) {
      throw new ApiError(CODE_EXISTS, HttpStatus.BAD_REQUEST);
    }
    const current = await this.products.findById(id);
    if (!current) throw new ApiError(PRODUCT_NOT_FOUND, HttpStatus.NOT_FOUND);

    const changes: Partial<Product> = Object.fromEntries(
      (
        [
          'name',
          'code',
          'wholesalePrice',
          'retailPrice',
          'tax',
          'description',
          'unit',
        ] as const
      )
        .filter((key) => dto[key] !== undefined)
        .map((key) => [key, dto[key]]),
    );
    if (categoryId) changes.categoryId = categoryId;
    const uploaded = await this.upload(files);
    if (uploaded.length > 0) changes.img = uploaded;

    try {
      await this.products.update(id, changes);
    } catch (error) {
      await this.discard(uploaded);
      throw this.duplicate(error);
    }
    if (uploaded.length > 0) await this.discard(current.img);
    return toProductResponse((await this.products.findById(id)) ?? current);
  }

  /** A product still used by orders or stock is refused (409, global filter). */
  async delete(id: string): Promise<void> {
    const product = await this.products.findById(id);
    if (!product || !(await this.products.delete(id))) {
      throw new ApiError(PRODUCT_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    await this.discard(product.img);
  }

  async byCategory(categoryId: string) {
    if (!(await this.products.categoryExists(categoryId))) {
      throw new ApiError('Category not found', HttpStatus.NOT_FOUND);
    }
    return (await this.products.byCategory(categoryId)).map(toProductResponse);
  }

  private async checkCategory(id: string, value: unknown): Promise<void> {
    if (!(await this.products.categoryExists(id))) {
      throw LegacyValidationException.single(
        'category',
        'Category not found',
        value,
        'body',
      );
    }
  }

  private async upload(files: UploadedFile[]): Promise<string[]> {
    const urls: string[] = [];
    try {
      for (const file of files) {
        urls.push((await this.images.upload(file, IMAGE_FOLDER)).url);
      }
      return urls;
    } catch (error) {
      this.logger.error('Product image upload failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      await this.discard(urls);
      throw new ApiError('Upload failed', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  private async discard(urls: string[]): Promise<void> {
    for (const url of urls) await this.images.delete(url);
  }

  private duplicate(error: unknown): unknown {
    return isUniqueViolation(error)
      ? new ApiError(CODE_EXISTS, HttpStatus.BAD_REQUEST)
      : error;
  }
}
