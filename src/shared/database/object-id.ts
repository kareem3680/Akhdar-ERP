import { randomBytes } from 'node:crypto';

// Identifiers keep the legacy MongoDB ObjectId format (24 hex characters) so
// that ids already held by clients and migrated rows stay valid.
const processUnique = randomBytes(5);
let counter = randomBytes(3).readUIntBE(0, 3);

export function newObjectId(): string {
  const buffer = Buffer.alloc(12);
  buffer.writeUInt32BE(Math.floor(Date.now() / 1000), 0);
  processUnique.copy(buffer, 4);
  counter = (counter + 1) % 0xffffff;
  buffer.writeUIntBE(counter, 9, 3);
  return buffer.toString('hex');
}

export const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;

export function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID_PATTERN.test(value);
}
