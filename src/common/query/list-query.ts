import { BadRequestException } from '@nestjs/common';
import type { ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import type { ColumnMetadata } from 'typeorm/metadata/ColumnMetadata.js';

export interface PaginationResult {
  currentPage: number;
  limit: number;
  totalDocs: number;
  totalPages: number;
  next?: number;
  prev?: number;
}

export interface Page<T> {
  results: number;
  data: T[];
  paginationResult: PaginationResult;
}

export type RawQuery = Record<string, unknown>;

export interface ListOptions<T extends ObjectLiteral> {
  /** Extra conditions applied before the client's filters (ownership, soft delete, status). */
  scope?: (qb: SelectQueryBuilder<T>, alias: string) => void;
  /** Relations to load, as `alias.property` joins (`category`, `customer`, ...). */
  relations?: string[];
  /** Columns searched by `keyword`; defaults to every string column. */
  searchable?: string[];
  /** Column names a client may not filter or sort on (secrets, internal state). */
  hidden?: string[];
}

const RESERVED = new Set([
  'limit',
  'page',
  'fields',
  'sort',
  'keyword',
  'from',
  'to',
]);
const RANGE = /^(.+)\[(gte|gt|lte|lt)\]$/;
const OPERATORS = { gte: '>=', gt: '>', lte: '<=', lt: '<' } as const;
export const MAX_PAGE_SIZE = 1000;

function last(value: unknown): unknown {
  return Array.isArray(value) ? value[value.length - 1] : value;
}

function text(value: unknown): string | undefined {
  const single = last(value);
  return typeof single === 'string' ? single : undefined;
}

function isStringColumn(column: ColumnMetadata): boolean {
  return (
    [
      'varchar',
      'character varying',
      'text',
      'citext',
      'char',
      'character',
      'enum',
    ].includes(String(column.type)) || column.type === String
  );
}

function coerce(column: ColumnMetadata, raw: string): unknown {
  const type = String(column.type);
  if (type === 'boolean' || column.type === Boolean) {
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } else if (
    [
      'numeric',
      'integer',
      'int',
      'double precision',
      'real',
      'smallint',
      'bigint',
    ].includes(type) ||
    column.type === Number
  ) {
    const number = Number(raw);
    if (raw.trim() !== '' && Number.isFinite(number)) return number;
  } else if (
    type === 'timestamptz' ||
    type === 'date' ||
    column.type === Date
  ) {
    const date = new Date(raw);
    if (!Number.isNaN(date.getTime())) return date;
  } else {
    return raw;
  }
  throw new BadRequestException(
    `🛑 Invalid value for ${column.propertyName}: ${raw}`,
  );
}

function parsePositiveInt(value: unknown, fallback: number): number {
  const parsed = Number.parseInt(text(value) ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * The legacy `ApiFeatures` list behaviour on TypeORM: exact filters, `field[gte|gt|lte|lt]`
 * ranges, `from`/`to` on `createdAt`, case-insensitive `keyword` search, `sort`, and
 * `page`/`limit` pagination. Only real, visible columns can be filtered or sorted on; a
 * reference is also filtered by its legacy name (`category` for `categoryId`).
 */
export async function findPage<T extends ObjectLiteral>(
  repository: Repository<T>,
  query: RawQuery,
  options: ListOptions<T> = {},
): Promise<Page<T>> {
  const alias = 'entity';
  const metadata = repository.metadata;
  const hidden = new Set(options.hidden ?? []);
  const columns = new Map(
    metadata.columns
      .filter(
        (column) =>
          // Explicit foreign key columns (`categoryId`) stay; columns a relation generates do not.
          column.propertyName !== column.relationMetadata?.propertyName &&
          !hidden.has(column.propertyName) &&
          !column.embeddedMetadata,
      )
      .map((column) => [column.propertyName, column]),
  );
  const references = new Map<string, ColumnMetadata>();
  for (const relation of metadata.manyToOneRelations) {
    const [join] = relation.joinColumns;
    const column = metadata.columns.find(
      (candidate) => candidate.databaseName === join?.databaseName,
    );
    if (
      relation.joinColumns.length === 1 &&
      column &&
      !hidden.has(relation.propertyName) &&
      !hidden.has(column.propertyName)
    ) {
      references.set(relation.propertyName, column);
    }
  }

  const qb = repository.createQueryBuilder(alias);
  for (const relation of options.relations ?? []) {
    const [parent, child] = relation.includes('.')
      ? relation.split('.', 2)
      : [alias, relation];
    qb.leftJoinAndSelect(`${parent}.${child}`, child as string);
  }
  options.scope?.(qb, alias);

  let index = 0;
  for (const [key, value] of Object.entries(query)) {
    if (RESERVED.has(key)) continue;
    const raw = text(value);
    if (raw === undefined) continue;
    const range = RANGE.exec(key);
    const name = range ? (range[1] as string) : key;
    const column = columns.get(name) ?? references.get(name);
    if (!column) continue;
    const parameter = `filter${index++}`;
    if (range) {
      const operator = OPERATORS[range[2] as keyof typeof OPERATORS];
      qb.andWhere(`${alias}.${column.propertyName} ${operator} :${parameter}`, {
        [parameter]: coerce(column, raw),
      });
    } else {
      qb.andWhere(`${alias}.${column.propertyName} = :${parameter}`, {
        [parameter]: coerce(column, raw),
      });
    }
  }

  const from = text(query.from);
  const to = text(query.to);
  if ((from || to) && columns.has('createdAt')) {
    const createdAt = columns.get('createdAt') as ColumnMetadata;
    if (from)
      qb.andWhere(`${alias}.createdAt >= :from`, {
        from: coerce(createdAt, from),
      });
    if (to)
      qb.andWhere(`${alias}.createdAt <= :to`, { to: coerce(createdAt, to) });
  }

  const keyword = text(query.keyword);
  if (keyword) {
    const searchable = (
      options.searchable ??
      [...columns.values()].filter(isStringColumn).map((c) => c.propertyName)
    ).filter((name) => columns.has(name));
    if (searchable.length) {
      const pattern = `%${keyword.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
      qb.andWhere(
        `(${searchable.map((name) => `CAST(${alias}.${name} AS text) ILIKE :keyword`).join(' OR ')})`,
        { keyword: pattern },
      );
    }
  }

  const sort = text(query.sort);
  const sortFields = (sort ? sort.split(',') : ['-createdAt'])
    .map((field) => field.trim())
    .filter((field) => columns.has(field.replace(/^-/, '')));
  if (!sortFields.length)
    sortFields.push(columns.has('createdAt') ? '-createdAt' : 'id');
  sortFields.forEach((field, position) => {
    const descending = field.startsWith('-');
    const name = descending ? field.slice(1) : field;
    if (position === 0)
      qb.orderBy(`${alias}.${name}`, descending ? 'DESC' : 'ASC');
    else qb.addOrderBy(`${alias}.${name}`, descending ? 'DESC' : 'ASC');
  });
  qb.addOrderBy(`${alias}.id`, 'ASC');

  const page = parsePositiveInt(query.page, 1);
  const limit = Math.min(parsePositiveInt(query.limit, 10), MAX_PAGE_SIZE);
  const skip = (page - 1) * limit;
  const [data, totalDocs] = await qb.skip(skip).take(limit).getManyAndCount();

  const paginationResult: PaginationResult = {
    currentPage: page,
    limit,
    totalDocs,
    totalPages: Math.ceil(totalDocs / limit),
  };
  if (page * limit < totalDocs) paginationResult.next = page + 1;
  if (skip > 0) paginationResult.prev = page - 1;

  return { results: data.length, data, paginationResult };
}

/**
 * Legacy `fields=a,b`: keeps only the listed keys of each mapped item, and its id (`id`,
 * or `_id` in the responses that were raw documents, which MongoDB always selected).
 */
export function pickFields<T extends Record<string, unknown>>(
  items: T[],
  fields: unknown,
): Partial<T>[] {
  const list = text(fields);
  if (!list) return items;
  const wanted = new Set([
    'id',
    '_id',
    ...list
      .split(',')
      .map((field) => field.trim())
      .filter(Boolean),
  ]);
  return items.map(
    (item) =>
      Object.fromEntries(
        Object.entries(item).filter(([key]) => wanted.has(key)),
      ) as Partial<T>,
  );
}
