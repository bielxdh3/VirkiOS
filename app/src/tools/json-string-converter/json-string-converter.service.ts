// The wrapping brackets let parseBigNum keep the digits of a number that is the whole input.
export function parseJsonString(value: string): string {
  JSON.parse(value); // strict JSON only: parseBigNum alone would also take JSON5
  const [parsed] = JSON.parseBigNum(`[${value}]`);
  return typeof parsed === 'string' ? parsed : JSON.stringify(parsed, null, 2);
}
