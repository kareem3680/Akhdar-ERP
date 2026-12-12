import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import { CategoriesRepository } from './categories.repository.js';
import { toCategoryResponse } from './category.response.js';
import type { CreateCategoryDto } from './dto/create-category.dto.js';
import type { UpdateCategoryDto } from './dto/update-category.dto.js';

const ALREADY_EXISTS = '🛑 Category already exists';
const notFound = (id: string) =>
  new ApiError(`🛑 No document for this ID: ${id}`, HttpStatus.NOT_FOUND);

@Injectable()
export class CategoriesService {
  constructor(private readonly categories: CategoriesRepository) {}

  async create(dto: CreateCategoryDto) {
    if (await this.categories.nameTaken(dto.category)) {
      throw new ApiError(ALREADY_EXISTS, HttpStatus.BAD_REQUEST);
    }
    try {
      return toCategoryResponse(await this.categories.create(dto.category));
    } catch (error) {
      throw this.duplicate(error);
    }
  }

  async list(query: RawQuery) {
    const page = await this.categories.page(query);
    return {
      results: page.results,
      data: pickFields(page.data.map(toCategoryResponse), query.fields),
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const category = await this.categories.findById(id);
    if (!category) throw notFound(id);
    return toCategoryResponse(category);
  }

  async update(id: string, dto: UpdateCategoryDto) {
    if (
      dto.category !== undefined &&
      (await this.categories.nameTaken(dto.category, id))
    ) {
      throw new ApiError(ALREADY_EXISTS, HttpStatus.BAD_REQUEST);
    }
    if (!(await this.categories.findById(id))) throw notFound(id);
    if (dto.category !== undefined) {
      try {
        await this.categories.update(id, { category: dto.category });
      } catch (error) {
        throw this.duplicate(error);
      }
    }
    return this.get(id);
  }

  /** A category still used by products is refused (409, global filter). */
  async delete(id: string): Promise<void> {
    if (!(await this.categories.delete(id))) throw notFound(id);
  }

  private duplicate(error: unknown): unknown {
    return isUniqueViolation(error)
      ? new ApiError(ALREADY_EXISTS, HttpStatus.BAD_REQUEST)
      : error;
  }
}
