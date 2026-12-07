// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/list/duplicate/duplicate.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { duplicateList } from './service';

describe('duplicateList function', () => {
  it('should duplicate elements correctly with symbol split', () => {
    const input = 'Hello World';
    const result = duplicateList('symbol', ' ', ' ', input, true, false, 2);
    expect(result).toBe('Hello World Hello World');
  });

  it('should duplicate elements correctly with regex split', () => {
    const input = 'Hello||World';
    const result = duplicateList('regex', '\\|\\|', ' ', input, true, false, 2);
    expect(result).toBe('Hello World Hello World');
  });

  it('should handle fractional duplication', () => {
    const input = 'Hello World';
    const result = duplicateList('symbol', ' ', ' ', input, true, false, 1.5);
    expect(result).toBe('Hello World Hello');
  });

  it('should handle reverse option correctly', () => {
    const input = 'Hello World';
    const result = duplicateList('symbol', ' ', ' ', input, true, true, 2);
    expect(result).toBe('Hello World World Hello');
  });

  it('should handle concatenate option correctly', () => {
    const input = 'Hello World';
    const result = duplicateList('symbol', ' ', ' ', input, false, false, 2);
    expect(result).toBe('Hello Hello World World');
  });

  it('should handle interweaving option correctly', () => {
    const input = 'Hello World';
    const result = duplicateList('symbol', ' ', ' ', input, false, false, 2);
    expect(result).toBe('Hello Hello World World');
  });

  it('should throw an error for negative copies', () => {
    expect(() =>
      duplicateList('symbol', ' ', ' ', 'Hello World', true, false, -1)
    ).toThrow('Number of copies cannot be negative');
  });

  it('should handle interweaving option correctly 2', () => {
    const input = "je m'appelle king";
    const result = duplicateList('symbol', ' ', ', ', input, false, true, 2.1);
    expect(result).toBe("je, king, m'appelle, m'appelle, king, je");
  });

  it('should handle interweaving option correctly 3', () => {
    const input = "je m'appelle king";
    const result = duplicateList('symbol', ' ', ', ', input, false, true, 1);
    expect(result).toBe("je, m'appelle, king");
  });

  it('should handle interweaving option correctly 3', () => {
    const input = "je m'appelle king";
    const result = duplicateList('symbol', ' ', ', ', input, true, true, 2.7);
    expect(result).toBe(
      "je, m'appelle, king, king, m'appelle, je, king, m'appelle"
    );
  });
});

describe('list-duplicates tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'list-duplicates')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const run = async (text: string, change: Record<string, unknown> = {}) => {
    const c = await config();
    const defaults = Object.fromEntries(c.options.map((o) => [o.key, o.default]));
    return c.run({ id: 'texto', text }, { ...defaults, ...change }, ctx);
  };
  const ok = (text: string) => ({ id: 'texto', status: 'ok', text });
  const failed = (code: string) => expect.objectContaining({ status: 'error', error: expect.objectContaining({ code }) });

  it('uses the text template with the original options and defaults', async () => {
    const { template, options } = await config();
    expect(template).toBe('texto');
    expect(options.map((o) => [o.key, o.kind, o.default])).toEqual([
      ['splitOperatorType', 'segmented', 'symbol'],
      ['splitSeparator', 'text', ' '],
      ['joinSeparator', 'text', ' '],
      ['copy', 'number', 2],
      ['concatenate', 'toggle', true],
      ['reverse', 'toggle', false],
    ]);
  });

  it('run duplicates with the defaults', async () => {
    expect(await run('Hello World')).toEqual(ok('Hello World Hello World'));
    expect(await run('apple banana cherry', { copy: 1.7 })).toEqual(ok('apple banana cherry apple banana'));
  });

  it('run turns a typed \\n of the separator into a line break, as the original result box does', async () => {
    expect(await run('a b', { joinSeparator: '\\n', copy: 1 })).toEqual(ok('a\nb'));
  });

  it('run explains a bad number of copies', async () => {
    expect(await run('a b', { copy: null })).toEqual(failed('bad-copies'));
    expect(await run('a b', { copy: 0.5, concatenate: false })).toEqual(failed('bad-copies'));
    expect(await run('a b', { copy: 0.5, reverse: true })).toEqual(failed('bad-copies'));
    expect(await run('a b', { copy: 0.5 })).toEqual(ok('a'));
  });

  it('run explains a broken regular expression', async () => {
    expect(await run('a b', { splitOperatorType: 'regex', splitSeparator: '(' })).toEqual(failed('bad-regex'));
  });
});
