import { describe, expect, it } from 'vitest';
import { decodeText, readText } from './read-text';

const bytes = (...b: number[]) => Uint8Array.from(b);

describe('decodeText', () => {
  it('reads UTF-8 and drops a leading BOM', () => {
    expect(decodeText(bytes(0xEF, 0xBB, 0xBF, 0x4A, 0x6F, 0x73, 0xC3, 0xA9))).toBe('José');
  });

  it('falls back to Windows-1252 when the bytes are not valid UTF-8 (Brazilian Excel and old .txt files)', () => {
    expect(decodeText(bytes(0x4A, 0x6F, 0x73, 0xE9, 0x3B, 0x31))).toBe('José;1');
    // 0x80 is the euro sign in Windows-1252; plain Latin-1 would give a control character.
    expect(decodeText(bytes(0x80, 0x93, 0x94))).toBe('€“”');
  });

  it('honours a UTF-16 byte order mark', () => {
    expect(decodeText(bytes(0xFF, 0xFE, 0x4A, 0x00, 0xE9, 0x00))).toBe('Jé');
    expect(decodeText(bytes(0xFE, 0xFF, 0x00, 0x4A, 0x00, 0xE9))).toBe('Jé');
  });

  it('keeps real UTF-8 that merely looks odd', () => {
    expect(decodeText(new TextEncoder().encode('日本語 ✓'))).toBe('日本語 ✓');
  });
});

describe('readText', () => {
  it('reads a file with the same rules', async () => {
    expect(await readText(new File([bytes(0x4A, 0x6F, 0x73, 0xE9)], 'x.txt'))).toBe('José');
  });
});
