import type { Category } from './category.entity.js';

/** The legacy `sanitizeCategory` shape. */
export const toCategoryResponse = (category: Category) => ({
  id: category.id,
  category: category.category,
  createdAt: category.createdAt,
  updatedAt: category.updatedAt,
});
