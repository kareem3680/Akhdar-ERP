import { QueryFailedError } from 'typeorm';

function sqlState(error: unknown): string | undefined {
  if (!(error instanceof QueryFailedError)) return undefined;
  const code = (error.driverError as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

export const isUniqueViolation = (error: unknown): boolean =>
  sqlState(error) === '23505';
export const isForeignKeyViolation = (error: unknown): boolean =>
  sqlState(error) === '23503';
