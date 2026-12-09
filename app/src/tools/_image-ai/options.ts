// Reading option values: a number field the user emptied arrives as null, a text field may be anything.
export { num, text, pick };

function num(value: unknown, fallback: number, min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY): number {
  const n = value === null || value === undefined || value === '' ? Number.NaN : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

const text = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);

/** `value` when it is one of the allowed strings, else the first one. */
function pick<T extends string>(value: unknown, allowed: readonly T[]): T {
  return allowed.includes(value as T) ? (value as T) : allowed[0];
}
