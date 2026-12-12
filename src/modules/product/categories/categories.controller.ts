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
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import { CategoriesService } from './categories.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';

const categoryId = new ObjectIdPipe('Invalid Category ID Format');

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @Can.Anyone()
  async list(@Query() query: RawQuery) {
    return {
      message: 'Categories fetched successfully',
      ...(await this.categories.list(query)),
    };
  }

  @Post()
  @Roles('admin')
  async create(@Body() body: CreateCategoryDto) {
    return {
      message: 'Category created successfully',
      data: await this.categories.create(body),
    };
  }

  @Get(':id')
  @Public()
  async get(@Param('id', categoryId) id: string) {
    return {
      message: 'Category retrieved successfully',
      data: await this.categories.get(id),
    };
  }

  @Patch(':id')
  @Roles('admin')
  async update(
    @Param('id', categoryId) id: string,
    @Body() body: UpdateCategoryDto,
  ) {
    return {
      message: 'Category updated successfully',
      data: await this.categories.update(id, body),
    };
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id', categoryId) id: string): Promise<void> {
    await this.categories.delete(id);
  }
}
