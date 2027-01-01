import '@/utils/json5-bignum';

export function parseTypedValue(value: string): unknown {
  if (value === '') {
    return value;
  }

  try {
    const parsed = JSON.parseBigNum(`[${value}, "__virk_i_os_end__"]`) as unknown[];
    if (Array.isArray(parsed) && parsed.length === 2 && parsed[1] === '__virk_i_os_end__') {
      return parsed[0];
    }
    return value;
  } catch {
    return value;
  }
}

export function parseTypedRows(rows: Record<string, string>[]): Record<string, unknown>[] {
  return rows.map((row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [key, parseTypedValue(value)])),
  );
}