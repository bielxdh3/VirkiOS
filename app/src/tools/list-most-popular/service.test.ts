// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/list/find-most-popular/find-most-popular.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { TopItemsList } from './service';

describe('TopItemsList function', () => {
  it('should handle sorting alphabetically ignoring case', () => {
    const input = 'Apple,banana,apple,Orange,Banana,apple';
    const result = TopItemsList(
      'symbol',
      'alphabetic',
      'count',
      ',',
      input,
      false,
      true,
      false
    );
    expect(result).toEqual('apple: 3\n' + 'banana: 2\n' + 'orange: 1');
  });

  it('should handle sorting by count and not ignoring case', () => {
    const input = 'apple,banana,apple,orange,banana,apple,Banana';
    const result = TopItemsList(
      'symbol',
      'count',
      'count',
      ',',
      input,
      false,
      false,
      false
    );
    expect(result).toEqual(
      'apple: 3\n' + 'banana: 2\n' + 'orange: 1\n' + 'Banana: 1'
    );
  });

  it('should handle regex split operator', () => {
    const input = 'apple123banana456apple789orange012banana345apple678';
    const result = TopItemsList(
      'regex',
      'count',
      'count',
      '\\d+',
      input,
      false,
      false,
      false
    );
    expect(result).toEqual('apple: 3\n' + 'banana: 2\n' + 'orange: 1');
  });

  it('should handle percentage display format', () => {
    const input = 'apple,banana,apple,orange,banana,apple';
    const result = TopItemsList(
      'symbol',
      'count',
      'percentage',
      ',',
      input,
      false,
      false,
      false
    );
    expect(result).toEqual(
      'apple: 3 (50.00%)\n' + 'banana: 2 (33.33%)\n' + 'orange: 1 (16.67%)'
    );
  });

  it('should handle total display format', () => {
    const input = 'apple,banana,apple,orange,banana,apple';
    const result = TopItemsList(
      'symbol',
      'count',
      'total',
      ',',
      input,
      false,
      false,
      false
    );
    expect(result).toEqual(
      'apple: 3 (3 / 6)\n' + 'banana: 2 (2 / 6)\n' + 'orange: 1 (1 / 6)'
    );
  });

  it('should handle trimming and ignoring empty items', () => {
    const input = ' apple , banana , apple , orange , banana , apple ';
    const result = TopItemsList(
      'symbol',
      'count',
      'count',
      ',',
      input,
      true,
      false,
      true
    );
    expect(result).toEqual('apple: 3\n' + 'banana: 2\n' + 'orange: 1');
  });
});

describe('list-most-popular tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'list-most-popular')!;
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
      ['splitSeparatorType', 'segmented', 'symbol'],
      ['splitSeparator', 'text', ','],
      ['deleteEmptyItems', 'toggle', false],
      ['trimItems', 'toggle', false],
      ['ignoreItemCase', 'toggle', false],
      ['displayFormat', 'segmented', 'count'],
      ['sortingMethod', 'segmented', 'alphabetic'],
    ]);
  });

  it('run counts with the defaults', async () => {
    expect(await run('b,a,b')).toEqual(ok('a: 1\nb: 2'));
  });

  it('run counts items named like object properties', async () => {
    expect(await run('constructor,toString,__proto__,constructor')).toEqual(ok('__proto__: 1\nconstructor: 2\ntoString: 1'));
  });

  it('run explains a broken regular expression', async () => {
    expect(await run('a,b', { splitSeparatorType: 'regex', splitSeparator: '[' })).toEqual(failed('bad-regex'));
  });
});
