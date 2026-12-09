/// <reference types="vite/client" />
import { getMetadataArgsStorage } from 'typeorm';

/**
 * Every entity class in src/modules, whether or not a module registers it yet,
 * so schema checks cover the whole model.
 */
export function allEntities(): Function[] {
  const modules = import.meta.glob<Record<string, unknown>>(
    '../../src/modules/**/*.entity.ts',
    {
      eager: true,
    },
  );
  const tables = new Set(
    getMetadataArgsStorage().tables.map((table) => table.target),
  );
  return Object.values(modules)
    .flatMap((module) => Object.values(module))
    .filter(
      (value): value is Function =>
        typeof value === 'function' && tables.has(value),
    );
}
