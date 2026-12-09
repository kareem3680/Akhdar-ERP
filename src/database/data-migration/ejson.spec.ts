import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  readDump,
  toDate,
  toInteger,
  toNumber,
  toObjectId,
  toText,
} from './ejson.js';

describe('Extended JSON values', () => {
  it('reads object ids in relaxed and canonical form', () => {
    expect(toObjectId({ $oid: '64B7F0C2A1B2C3D4E5F60718' })).toBe(
      '64b7f0c2a1b2c3d4e5f60718',
    );
    expect(toObjectId('64b7f0c2a1b2c3d4e5f60718')).toBe(
      '64b7f0c2a1b2c3d4e5f60718',
    );
    expect(toObjectId('not-an-id')).toBeNull();
    expect(toObjectId(undefined)).toBeNull();
  });

  it('reads dates as ISO strings and epoch milliseconds', () => {
    expect(toDate({ $date: '2024-03-01T10:00:00.000Z' })?.toISOString()).toBe(
      '2024-03-01T10:00:00.000Z',
    );
    expect(
      toDate({ $date: { $numberLong: '1709287200000' } })?.toISOString(),
    ).toBe('2024-03-01T10:00:00.000Z');
    expect(toDate({ $date: 'garbage' })).toBeNull();
  });

  it('reads numbers in every numeric wrapper', () => {
    expect(toNumber(12.5)).toBe(12.5);
    expect(toNumber({ $numberInt: '7' })).toBe(7);
    expect(toNumber({ $numberDouble: '1.25' })).toBe(1.25);
    expect(toNumber({ $numberDecimal: '99.99' })).toBe(99.99);
    expect(toNumber({ $numberDouble: 'NaN' })).toBeNull();
    expect(toInteger({ $numberLong: '1001' })).toBe(1001);
    expect(toText(5)).toBe('5');
  });

  it('reads JSON-array and line-delimited dumps', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ejson-'));
    await writeFile(join(dir, 'array.json'), '[{"a":1},{"a":2}]');
    await writeFile(join(dir, 'lines.json'), '{"a":1}\n{"a":2}\n');
    await writeFile(join(dir, 'empty.json'), '');
    expect(await readDump(join(dir, 'array.json'))).toHaveLength(2);
    expect(await readDump(join(dir, 'lines.json'))).toHaveLength(2);
    expect(await readDump(join(dir, 'empty.json'))).toEqual([]);
  });
});
