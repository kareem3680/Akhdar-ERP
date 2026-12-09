import type { ArgumentMetadata } from '@nestjs/common';
import { IsInt, IsString, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { LegacyValidationException } from './exceptions/legacy-validation.exception.js';
import { sanitizeValue } from './middleware/sanitize-input.middleware.js';
import { LegacyValidationPipe } from './pipes/legacy-validation.pipe.js';
import { ObjectIdPipe } from './pipes/object-id.pipe.js';
import { pickFields } from './query/list-query.js';
import { compact } from './utils/compact.js';
import { isObjectId, newObjectId } from '../shared/database/object-id.js';

class ItemDto {
  @IsInt({ message: 'quantity must be an integer' })
  @Min(1, { message: 'quantity must be at least 1' })
  quantity: number;
}

class OrderDto {
  @IsString({ message: 'name must be a string' })
  name: string;

  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  products: ItemDto[];
}

describe('common building blocks', () => {
  it('generates unique ObjectId-format identifiers', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newObjectId()));
    expect(ids.size).toBe(1000);
    for (const id of ids) expect(isObjectId(id)).toBe(true);
  });

  it('reports validation failures as the legacy express-validator list', async () => {
    const pipe = new LegacyValidationPipe();
    const metadata: ArgumentMetadata = { type: 'body', metatype: OrderDto };
    const error = await pipe
      .transform(
        { name: 5, products: [{ quantity: 0 }], extra: true },
        metadata,
      )
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LegacyValidationException);
    expect((error as LegacyValidationException).errors).toEqual([
      {
        type: 'field',
        value: 5,
        msg: 'name must be a string',
        path: 'name',
        location: 'body',
      },
      {
        type: 'field',
        value: 0,
        msg: 'quantity must be at least 1',
        path: 'products[0].quantity',
        location: 'body',
      },
    ]);
  });

  it('strips properties a DTO does not declare', async () => {
    const result = await new LegacyValidationPipe().transform(
      { name: 'a', products: [], role: 'admin' },
      { type: 'body', metatype: OrderDto },
    );
    expect(result).toEqual(
      Object.assign(new OrderDto(), { name: 'a', products: [] }),
    );
  });

  it('rejects malformed ids with the route message', () => {
    const pipe = new ObjectIdPipe('Invalid User Id Format');
    expect(
      pipe.transform('65A1B2C3D4E5F60718293A4B', { type: 'param', data: 'id' }),
    ).toBe('65a1b2c3d4e5f60718293a4b');
    expect(() => pipe.transform('nope', { type: 'param', data: 'id' })).toThrow(
      LegacyValidationException,
    );
  });

  it('sanitizes strings like the legacy DOMPurify pass', () => {
    expect(
      sanitizeValue({
        note: '<img src=x onerror=alert(1)>hi',
        nested: ['<b>ok</b>'],
        n: 3,
      }),
    ).toEqual({
      note: '<img src="x">hi',
      nested: ['<b>ok</b>'],
      n: 3,
    });
  });

  it('drops nulls and picks requested fields', () => {
    expect(compact({ a: 1, b: null, c: undefined, d: false })).toEqual({
      a: 1,
      d: false,
    });
    expect(pickFields([{ id: '1', name: 'x', email: 'y' }], 'name')).toEqual([
      { id: '1', name: 'x' },
    ]);
  });
});
