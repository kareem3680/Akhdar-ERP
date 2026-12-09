import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { DataSource, QueryRunner } from 'typeorm';
import { type Row, type TableSpec, TABLE_SPECS } from './collections.js';
import { type MongoDoc, readDump } from './ejson.js';

export interface MigrationOptions {
  /** Directory holding `<collection>.json` files written by `mongoexport`. */
  inputDir: string;
  /** Commit the transaction; without it every change is rolled back (dry run). */
  commit: boolean;
  /** Commit even when rows were skipped for dangling required references. */
  allowSkips: boolean;
  /** Rows per table re-read from PostgreSQL and compared column by column. */
  sampleSize: number;
}

export interface Issue {
  table: string;
  id: string | null;
  problem: string;
}

export interface TableReport {
  table: string;
  collection: string;
  documents: number;
  mapped: number;
  inserted: number;
  skipped: number;
  counted: number;
  sampled: number;
  mismatches: number;
}

export interface MigrationReport {
  missingDumps: string[];
  tables: TableReport[];
  issues: Issue[];
  committed: boolean;
  failure: string | null;
}

interface ColumnInfo {
  nullable: boolean;
  hasDefault: boolean;
  enumLabels: string[] | null;
  jsonb: boolean;
}

interface Deferred {
  table: string;
  column: string;
  id: string;
  target: string;
  refTable: string;
}

const MAX_PARAMETERS = 60_000;

async function select<T>(
  runner: QueryRunner,
  sql: string,
  parameters: unknown[] = [],
): Promise<T[]> {
  return (await runner.query(sql, parameters)) as T[];
}

async function selectCount(runner: QueryRunner, sql: string): Promise<number> {
  const [row] = await select<{ count: string }>(runner, sql);
  return Number(row?.count ?? Number.NaN);
}

async function loadColumns(
  runner: QueryRunner,
  tables: string[],
): Promise<Map<string, Map<string, ColumnInfo>>> {
  const rows = await select<{
    table_name: string;
    column_name: string;
    is_nullable: string;
    column_default: string | null;
    data_type: string;
    labels: string[] | null;
  }>(
    runner,
    `SELECT c.table_name, c.column_name, c.is_nullable, c.column_default, c.data_type,
            (SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder)
               FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
              WHERE t.typname = c.udt_name) AS labels
       FROM information_schema.columns c
      WHERE c.table_schema = current_schema() AND c.table_name = ANY($1)`,
    [tables],
  );
  const result = new Map<string, Map<string, ColumnInfo>>();
  for (const row of rows) {
    const columns = result.get(row.table_name) ?? new Map<string, ColumnInfo>();
    columns.set(row.column_name, {
      nullable: row.is_nullable === 'YES',
      hasDefault: row.column_default !== null,
      enumLabels: row.data_type === 'USER-DEFINED' ? row.labels : null,
      jsonb: row.data_type === 'jsonb',
    });
    result.set(row.table_name, columns);
  }
  for (const table of tables) {
    if (!result.has(table))
      throw new Error(
        `Table ${table} does not exist; run the schema migrations first`,
      );
  }
  return result;
}

function sameValue(expected: unknown, actual: unknown): boolean {
  if (expected === null || expected === undefined) return true;
  if (expected instanceof Date)
    return actual instanceof Date && actual.getTime() === expected.getTime();
  if (typeof expected === 'number') return Number(actual) === expected;
  if (typeof expected === 'object')
    return stableJson(expected) === stableJson(actual);
  return expected === actual;
}

function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) => {
    if (inner instanceof Date) return inner.toISOString();
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      return Object.fromEntries(
        Object.entries(inner).sort(([a], [b]) => a.localeCompare(b)),
      );
    }
    return inner;
  });
}

function rowKey(spec: TableSpec, row: Row): string | null {
  if (!spec.key) return typeof row.id === 'string' ? row.id : null;
  const parts = spec.key.map((column) => row[column]);
  return parts.every((part) => typeof part === 'string')
    ? parts.join(':')
    : null;
}

async function insertRows(
  runner: QueryRunner,
  table: string,
  rows: Row[],
  columns: Map<string, ColumnInfo>,
): Promise<void> {
  if (rows.length === 0) return;
  const names = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const chunkSize = Math.max(1, Math.floor(MAX_PARAMETERS / names.length));
  for (let start = 0; start < rows.length; start += chunkSize) {
    const parameters: unknown[] = [];
    const tuples = rows.slice(start, start + chunkSize).map((row) => {
      const values = names.map((name) => {
        const value = row[name];
        if (value === null || value === undefined) return 'DEFAULT';
        parameters.push(
          columns.get(name)?.jsonb ? JSON.stringify(value) : value,
        );
        return `$${parameters.length}`;
      });
      return `(${values.join(', ')})`;
    });
    await runner.query(
      `INSERT INTO "${table}" (${names.map((name) => `"${name}"`).join(', ')}) VALUES ${tuples.join(', ')}`,
      parameters,
    );
  }
}

/**
 * Copies `mongoexport` dumps into the PostgreSQL schema in one transaction.
 * MongoDB itself is never contacted; the dumps are only read.
 */
export async function runDataMigration(
  dataSource: DataSource,
  options: MigrationOptions,
): Promise<MigrationReport> {
  const report: MigrationReport = {
    missingDumps: [],
    tables: [],
    issues: [],
    committed: false,
    failure: null,
  };
  const tables = TABLE_SPECS.map((spec) => spec.table);

  const dumps = new Map<string, MongoDoc[]>();
  for (const collection of new Set(
    TABLE_SPECS.map((spec) => spec.collection),
  )) {
    const path = join(options.inputDir, `${collection}.json`);
    if (!existsSync(path)) {
      report.missingDumps.push(collection);
      dumps.set(collection, []);
      continue;
    }
    dumps.set(collection, await readDump(path));
  }

  const runner = dataSource.createQueryRunner();
  await runner.connect();
  try {
    const columnsByTable = await loadColumns(runner, tables);
    const total = await selectCount(
      runner,
      `SELECT (${tables.map((table) => `(SELECT count(*) FROM "${table}")`).join(' + ')})::text AS count`,
    );
    if (total !== 0)
      throw new Error(
        'The target database already holds data; migrate into an empty schema only',
      );

    await runner.startTransaction();
    const inserted = new Map<string, Set<string>>();
    const expected = new Map<string, Map<string, Row>>();
    const deferred: Deferred[] = [];

    for (const spec of TABLE_SPECS) {
      const columns =
        columnsByTable.get(spec.table) ?? new Map<string, ColumnInfo>();
      const documents = dumps.get(spec.collection) ?? [];
      const mapped = documents.flatMap((doc) => spec.rows(doc));
      const accepted: Row[] = [];
      const seen = new Set<string>();
      let duplicates = 0;
      const skip = (row: Row, problem: string): void => {
        report.issues.push({
          table: spec.table,
          id: rowKey(spec, row),
          problem: `skipped: ${problem}`,
        });
      };

      rows: for (const row of mapped) {
        const key = rowKey(spec, row);
        if (key === null) {
          skip(row, 'missing or invalid id');
          continue;
        }
        if (seen.has(key)) {
          duplicates += 1;
          continue;
        }
        seen.add(key);

        for (const [column, ref] of Object.entries(spec.refs ?? {})) {
          const target = row[column];
          if (typeof target !== 'string') {
            if (ref.required) {
              skip(row, `${column} is missing`);
              continue rows;
            }
            continue;
          }
          if (ref.deferred) {
            deferred.push({
              table: spec.table,
              column,
              id: key,
              target,
              refTable: ref.table,
            });
            row[column] = null;
            continue;
          }
          if (inserted.get(ref.table)?.has(target)) continue;
          if (ref.required) {
            skip(row, `${column} references a missing ${ref.table} row`);
            continue rows;
          }
          report.issues.push({
            table: spec.table,
            id: key,
            problem: `${column} cleared: missing ${ref.table} row`,
          });
          row[column] = null;
        }

        for (const [column, info] of columns) {
          const value = row[column];
          if (
            info.enumLabels &&
            typeof value === 'string' &&
            !info.enumLabels.includes(value)
          ) {
            if (!info.nullable && !info.hasDefault) {
              skip(row, `${column} has a value outside its enum`);
              continue rows;
            }
            report.issues.push({
              table: spec.table,
              id: key,
              problem: `${column} reset: value outside its enum`,
            });
            row[column] = null;
          }
          if (
            (row[column] === null || row[column] === undefined) &&
            !info.nullable &&
            !info.hasDefault
          ) {
            skip(row, `${column} is required but missing`);
            continue rows;
          }
        }

        const problem = spec.check?.(row) ?? null;
        if (problem) {
          skip(row, problem);
          continue;
        }
        accepted.push(row);
      }

      if (spec.sequence) {
        const { column, name } = spec.sequence;
        const values = accepted
          .map((row) => row[column])
          .filter((value): value is number => typeof value === 'number');
        if (values.length > 0)
          await runner.query('SELECT setval($1, $2)', [
            name,
            Math.max(...values),
          ]);
      }
      await insertRows(runner, spec.table, accepted, columns);

      const ids = inserted.get(spec.table) ?? new Set<string>();
      const rowsById = new Map<string, Row>();
      for (const row of accepted) {
        const key = rowKey(spec, row);
        if (key === null) continue;
        ids.add(key);
        rowsById.set(key, row);
      }
      inserted.set(spec.table, ids);
      expected.set(spec.table, rowsById);
      report.tables.push({
        table: spec.table,
        collection: spec.collection,
        documents: documents.length,
        mapped: mapped.length,
        inserted: accepted.length,
        skipped: mapped.length - accepted.length - duplicates,
        counted: 0,
        sampled: 0,
        mismatches: 0,
      });
    }

    for (const ref of deferred) {
      if (ref.target === ref.id) {
        report.issues.push({
          table: ref.table,
          id: ref.id,
          problem: `${ref.column} cleared: references itself`,
        });
        continue;
      }
      if (!inserted.get(ref.table)?.has(ref.id)) continue;
      if (!inserted.get(ref.refTable)?.has(ref.target)) {
        report.issues.push({
          table: ref.table,
          id: ref.id,
          problem: `${ref.column} cleared: missing ${ref.refTable} row`,
        });
        continue;
      }
      await runner.query(
        `UPDATE "${ref.table}" SET "${ref.column}" = $1 WHERE id = $2`,
        [ref.target, ref.id],
      );
      const row = expected.get(ref.table)?.get(ref.id);
      if (row) row[ref.column] = ref.target;
    }

    for (const table of report.tables) {
      const spec = TABLE_SPECS.find(
        (candidate) => candidate.table === table.table,
      );
      table.counted = await selectCount(
        runner,
        `SELECT count(*)::text AS count FROM "${table.table}"`,
      );
      if (!spec || spec.key) continue;

      const sample = [...(expected.get(table.table)?.values() ?? [])]
        .sort(() => Math.random() - 0.5)
        .slice(0, options.sampleSize);
      if (sample.length === 0) continue;
      const actualRows = await select<Row>(
        runner,
        `SELECT * FROM "${table.table}" WHERE id = ANY($1)`,
        [sample.map((row) => row.id)],
      );
      const actualById = new Map(actualRows.map((row) => [row.id, row]));
      table.sampled = sample.length;
      for (const row of sample) {
        const actual = actualById.get(row.id);
        const differing = Object.keys(row).filter(
          (column) => !actual || !sameValue(row[column], actual[column]),
        );
        if (differing.length === 0) continue;
        table.mismatches += 1;
        report.issues.push({
          table: table.table,
          id: typeof row.id === 'string' ? row.id : null,
          problem: `sampled diff: ${differing.join(', ')}`,
        });
      }
    }

    const countMismatch = report.tables.find(
      (table) => table.counted !== table.inserted,
    );
    const diffMismatch = report.tables.find((table) => table.mismatches > 0);
    const skipped = report.tables.some((table) => table.skipped > 0);
    if (countMismatch) {
      report.failure = `Row count mismatch in ${countMismatch.table}: inserted ${countMismatch.inserted}, found ${countMismatch.counted}`;
    } else if (diffMismatch) {
      report.failure = `Sampled rows differ from the source in ${diffMismatch.table}`;
    } else if (skipped && !options.allowSkips) {
      report.failure =
        'Rows were skipped; review the issues and rerun with --allow-skips to accept them';
    }

    if (options.commit && report.failure === null) {
      await runner.commitTransaction();
      report.committed = true;
    } else {
      await runner.rollbackTransaction();
    }
    return report;
  } catch (error) {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    throw error;
  } finally {
    await runner.release();
  }
}
