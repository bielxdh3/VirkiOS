import { describe, expect, it } from 'vitest';
import { compressText, decompressText } from './gzip-converter.service';

describe('gzip-converter service', () => {
  it('compresses and decompresses UTF-8 text in every format', () => {
    const text = 'Hello, 世界! 😊\nsecond line';

    for (const format of ['gzip', 'zlib', 'deflate'] as const) {
      const compressed = compressText(text, format);
      expect(decompressText(compressed)).toBe(text);
      expect(decompressText(`  ${compressed.slice(0, 8)}\n${compressed.slice(8)}  `)).toBe(text);
    }
  });

  it('returns an empty string for blank compressed input', () => {
    expect(decompressText('')).toBe('');
    expect(decompressText('   \n\t')).toBe('');
  });

  it('reports invalid base64 with a clear message', () => {
    expect(() => decompressText('not base64!')).toThrowError('Invalid base64 string');
  });

  it('reports base64 that is not compressed data with a clear message', () => {
    expect(() => decompressText('AAAA')).toThrowError('Invalid compressed data');
  });
});