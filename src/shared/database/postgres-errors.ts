import { QueryFailedError } from 'typeorm';

function sqlState(error: unknown): string | undefined {
  if (!(error instanceof QueryFailedError)) return undefined;
  const code = (error.driverError as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

export const isUniqueViolation = (error: unknown): boolean =>
  sqlState(error) === '23505';
/** 23503 foreign_key_violation, or 23001 restrict_violation (an ON DELETE RESTRICT reference). */
export const isForeignKeyViolation = (error: unknown): boolean => {
  const state = sqlState(error);
  return state === '23503' || state === '23001';
};
