import { readFile } from 'node:fs/promises';
import { isObjectId } from '../../shared/database/object-id.js';

/** One document of a `mongoexport` dump (Extended JSON v2, relaxed or canonical). */
export type MongoDoc = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function toObjectId(value: unknown): string | null {
  const raw = isRecord(value) ? value.$oid : value;
  return typeof raw === 'string' && isObjectId(raw) ? raw.toLowerCase() : null;
}

export function toDate(value: unknown): Date | null {
  let raw: unknown = isRecord(value) ? value.$date : value;
  if (isRecord(raw)) raw = raw.$numberLong;
  if (typeof raw === 'string' && /^-?\d+$/.test(raw)) raw = Number(raw);
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toNumber(value: unknown): number | null {
  let raw: unknown = value;
  if (isRecord(value)) {
    raw =
      value.$numberInt ??
      value.$numberLong ??
      value.$numberDouble ??
      value.$numberDecimal;
  }
  if (typeof raw === 'string' && raw.trim() !== '') raw = Number(raw);
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}

export function toInteger(value: unknown): number | null {
  const number = toNumber(value);
  return number === null ? null : Math.trunc(number);
}

export function toText(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  return null;
}

export function toBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function toRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

export function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Reads `mongoexport` output: a JSON array (`--jsonArray`) or one document per line. */
export async function readDump(path: string): Promise<MongoDoc[]> {
  const content = (await readFile(path, 'utf8')).trim();
  if (content === '') return [];
  const parsed: unknown = content.startsWith('[')
    ? JSON.parse(content)
    : content
        .split(/\r?\n/)
        .filter((line) => line.trim() !== '')
        .map((line) => JSON.parse(line) as unknown);
  if (!Array.isArray(parsed))
    throw new Error(`${path} is not a mongoexport dump`);
  return parsed.filter(isRecord);
}
