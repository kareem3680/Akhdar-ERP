/** The first instant of the date's month and of the next one (local time). */
export function monthBounds(now: Date): { start: Date; end: Date } {
  return {
    start: new Date(now.getFullYear(), now.getMonth(), 1),
    end: new Date(now.getFullYear(), now.getMonth() + 1, 1),
  };
}

/** Legacy order numbers: `<prefix>-<yyyymm>-<n>`, n padded to four digits. */
export function monthlyNumber(
  prefix: string,
  now: Date,
  sequence: number,
): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${prefix}-${now.getFullYear()}${month}-${String(sequence).padStart(4, '0')}`;
}
