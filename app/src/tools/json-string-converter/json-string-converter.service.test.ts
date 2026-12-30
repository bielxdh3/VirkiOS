import { describe, expect, it } from 'vitest';
import { parseJsonString } from './json-string-converter.service';
import '@/utils/json5-bignum';

describe('parseJsonString', () => {
  it('keeps every digit of big numbers, nested or alone', () => {
    expect(parseJsonString('{"id":12345678901234567890}')).toBe('{\n  "id": 12345678901234567890\n}');
    expect(parseJsonString('12345678901234567890')).toBe('12345678901234567890');
  });

  it('unwraps a string and rejects what is not strict JSON', () => {
    expect(parseJsonString('"say \\"hi\\""')).toBe('say "hi"');
    expect(() => parseJsonString("{'a':1}")).toThrow();
  });
});
