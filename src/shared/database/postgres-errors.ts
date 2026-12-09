import { QueryFailedError } from 'typeorm';

function sqlState(error: unknown): string | undefined {
  if (!(error instanceof QueryFailedError)) return undefined;
  const code = (error.driverError as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

export const isUniqueViolation = (error: unknown): boolean =>
  sqlState(error) === '23505';
/** 23503: an insert or update names a row that does not exist. */
export const isForeignKeyViolation = (error: unknown): boolean =>
  sqlState(error) === '23503';
/** 23001: a delete refused by an `ON DELETE RESTRICT` reference (the row is still used). */
export const isRestrictViolation = (error: unknown): boolean =>
  sqlState(error) === '23001';
