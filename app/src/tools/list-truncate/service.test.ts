// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/list/truncate/truncate.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';

import { type SplitOperatorType, truncateList } from './service';

describe('truncate function', () => {
  it('should remove at the end (one element) if end is set to true', () => {
    const input: string = 'apple, pineaple, lemon, orange';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const end = true;
    const length = 3;

    const result = truncateList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      end,
      length
    );

    expect(result).toBe('apple pineaple lemon');
  });

  it('should return 3 elements from the start  if end is set to true', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const end = true;
    const length = 3;

    const result = truncateList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      end,
      length
    );

    expect(result).toBe('apple pineaple lemon');
  });

  it('should return 3 elements from the start   if end is set to true', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const end = true;
    const length = 3;

    const result = truncateList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      end,
      length
    );

    expect(result).toBe('apple pineaple lemon');
  });

  it('should return 3 elements from the end if end is set to true', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const end = false;
    const length = 3;

    const result = truncateList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      end,
      length
    );

    expect(result).toBe('lemon orange mango');
  });

  it('should return a void string if length is set to 0', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const end = false;
    const length = 0;

    const result = truncateList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      end,
      length
    );

    expect(result).toBe('');
  });

  it('should return an element (first) string if length is set to 1 and end is set to true', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const end = true;
    const length = 1;

    const result = truncateList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      end,
      length
    );

    expect(result).toBe('apple');
  });

  it('should return an element (last) string if length is set to 1 and end is set to false', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const end = false;
    const length = 1;

    const result = truncateList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      end,
      length
    );

    expect(result).toBe('mango');
  });

  it('should throw an error if the length value is negative', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const end = false;
    const length = -5;

    expect(() => {
      truncateList(
        splitOperatorType,
        input,
        splitSeparator,
        joinSeparator,
        end,
        length
      );
    }).toThrow('Length value must be a positive number.');
  });

  it('should throw an error if the length value is left blank', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const end = false;

    expect(() => {
      truncateList(
        splitOperatorType,
        input,
        splitSeparator,
        joinSeparator,
        end
      );
    }).toThrow("Length value isn't a value number.");
  });
});

describe('list-truncate tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'list-truncate')!;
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
      ['splitSeparator', 'text', ','],
      ['joinSeparator', 'text', ','],
      ['length', 'number', 3],
      ['end', 'toggle', true],
    ]);
  });

  it('run keeps the first or the last items', async () => {
    expect(await run('a,b,c,d,e')).toEqual(ok('a,b,c'));
    expect(await run('a,b,c,d,e', { end: false, length: 2 })).toEqual(ok('d,e'));
  });

  it('run explains an empty length', async () => {
    expect(await run('a,b', { length: null })).toEqual(failed('bad-length'));
  });

  it('run explains a broken regular expression', async () => {
    expect(await run('a,b', { splitOperatorType: 'regex', splitSeparator: '(' })).toEqual(failed('bad-regex'));
  });
});
