// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/extract-substring/extract-substring.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { extractSubstring } from './service';

describe('extractSubstring', () => {
  it('should extract a substring from single-line input', () => {
    const input = 'hello world';
    const result = extractSubstring(input, 1, 4, false, false);
    expect(result).toBe('hell');
  });

  it('should extract and reverse a substring from single-line input', () => {
    const input = 'hello world';
    const result = extractSubstring(input, 1, 5, false, true);
    expect(result).toBe('olleh');
  });

  it('should extract substrings from multi-line input', () => {
    const input = 'hello\nworld';
    const result = extractSubstring(input, 1, 5, true, false);
    expect(result).toBe('hello\nworld');
  });

  it('should extract and reverse substrings from multi-line input', () => {
    const input = 'hello\nworld';
    const result = extractSubstring(input, 1, 4, true, true);
    expect(result).toBe('lleh\nlrow');
  });

  it('should handle empty input', () => {
    const input = '';
    const result = extractSubstring(input, 1, 5, false, false);
    expect(result).toBe('');
  });

  it('should handle start and length out of bounds', () => {
    const input = 'hello';
    const result = extractSubstring(input, 10, 5, false, false);
    expect(result).toBe('');
  });

  it('should handle negative start and length', () => {
    expect(() => extractSubstring('hello', -1, 5, false, false)).toThrow(
      'Start index must be greater than zero.'
    );
    expect(() => extractSubstring('hello', 1, -5, false, false)).toThrow(
      'Length value must be greater than or equal to zero.'
    );
  });

  it('should handle zero length', () => {
    const input = 'hello';
    const result = extractSubstring(input, 1, 0, false, false);
    expect(result).toBe('');
  });

  it('should work', () => {
    const input = 'je me nomme king\n22 est mon chiffre';
    const result = extractSubstring(input, 12, 7, true, false);
    expect(result).toBe(' king\nchiffre');
  });
});

describe('extract-substring tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'extract-substring')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const run = async (text: string, opts: Record<string, unknown> = {}) => {
    const tool = await config();
    const defaults = Object.fromEntries(tool.options.map((o) => [o.key, o.default]));
    return tool.run({ id: 'texto', text }, { ...defaults, ...opts }, ctx);
  };

  it('uses the text template with the original options and defaults, in order', async () => {
    const { template, options } = await config();
    expect(template).toBe('texto');
    expect(options.map((o) => [o.key, o.kind, o.default])).toEqual([
      ['start', 'number', 1],
      ['length', 'number', 5],
      ['multiLine', 'toggle', false],
      ['reverse', 'toggle', false],
    ]);
  });

  it('run follows the options (case 1)', async () => {
    expect(await run('The quick brown fox jumps over the lazy dog.', {})).toEqual({ id: 'texto', status: 'ok', text: 'The q' });
  });

  it('run follows the options (case 2)', async () => {
    expect(await run('First line\nSecond line\nThird line', { length: 3, multiLine: true, reverse: true })).toEqual({ id: 'texto', status: 'ok', text: 'riF\nceS\nihT' });
  });

  it('explains the failure as invalid-start', async () => {
    const result = await run('hello', { start: 0 });
    expect(result).toMatchObject({ status: 'error', error: { code: 'invalid-start' } });
    expect((await config()).errors).toContain('invalid-start');
  });

  it('explains the failure as invalid-length', async () => {
    const result = await run('hello', { length: -1 });
    expect(result).toMatchObject({ status: 'error', error: { code: 'invalid-length' } });
    expect((await config()).errors).toContain('invalid-length');
  });
});
