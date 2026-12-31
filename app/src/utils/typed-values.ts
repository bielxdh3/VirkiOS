import '@/utils/json5-bignum';

export function parseTypedValue(value: string): unknown {
  if (value === '') {
    return value;
  }

  try {
    const parsed = JSON.parseBigNum(`{"v":${value}}`) as { v: unknown };
    return parsed.v;
  } catch {
    return value;
  }
}

export function parseTypedRows(rows: Record<string, string>[]): Record<string, unknown>[] {
  return rows.map((row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [key, parseTypedValue(value)])),
  );
}