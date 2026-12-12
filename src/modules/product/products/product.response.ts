import { compact } from '../../../common/utils/compact.js';
import type { Product } from './product.entity.js';

/** The legacy `sanitizeProduct` shape; reads show the populated category. */
export function toProductResponse(product: Product) {
  const category = product.category;
  return compact({
    id: product.id,
    name: product.name,
    code: product.code,
    wholesalePrice: product.wholesalePrice,
    retailPrice: product.retailPrice,
    tax: product.tax,
    description: product.description,
    category: category
      ? {
          _id: category.id,
          category: category.category,
          createdAt: category.createdAt,
          updatedAt: category.updatedAt,
        }
      : product.categoryId,
    unit: product.unit,
    img: product.img,
    total: product.total,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  });
}
