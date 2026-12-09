/**
 * Drops `null` and `undefined` properties. MongoDB left unset fields out of documents,
 * so the legacy responses omitted them; PostgreSQL returns NULL for the same fields.
 */
export function compact<T extends object>(
  value: T,
): { [K in keyof T]: Exclude<T[K], null> } {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, item]) => item !== null && item !== undefined,
    ),
  ) as {
    [K in keyof T]: Exclude<T[K], null>;
  };
}
