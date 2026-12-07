// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/list/rotate/rotate.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { rotateList, type SplitOperatorType } from './service';

describe('rotate function', () => {
  it('should rotate right side if right is set to true', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = '  ';
    const step = 1;
    const right = true;

    const result = rotateList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      right,

      step
    );

    expect(result).toBe('mango  apple  pineaple  lemon  orange');
  });

  it('should rotate left side if right is set to true', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const step = 1;
    const right = false;

    const result = rotateList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      right,

      step
    );

    expect(result).toBe('pineaple lemon orange mango apple');
  });

  it('should rotate left side with 2 step if right is set to true', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const step = 2;
    const right = false;

    const result = rotateList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      right,

      step
    );

    expect(result).toBe('lemon orange mango apple pineaple');
  });

  it('should raise an error if step is negative', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const step = -2;
    const right = false;

    expect(() => {
      rotateList(
        splitOperatorType,
        input,
        splitSeparator,
        joinSeparator,
        right,
        step
      );
    }).toThrowError('Rotation step must be greater than zero.');
  });

  it('should raise an error if step is undefined', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ' ';
    const right = false;

    expect(() => {
      rotateList(
        splitOperatorType,
        input,
        splitSeparator,
        joinSeparator,
        right
      );
    }).toThrowError('Rotation step contains non-digits.');
  });
});

describe('list-rotate tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'list-rotate')!;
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
      ['right', 'toggle', true],
      ['step', 'number', 1],
      ['joinSeparator', 'text', ','],
    ]);
  });

  it('run rotates with the defaults', async () => {
    expect(await run('a,b,c')).toEqual(ok('c,a,b'));
    expect(await run('a,b,c', { right: false })).toEqual(ok('b,c,a'));
  });

  it('run takes an empty step as 1', async () => {
    expect(await run('a,b,c', { step: null })).toEqual(ok('c,a,b'));
  });

  it('run explains a broken regular expression', async () => {
    expect(await run('a,b', { splitOperatorType: 'regex', splitSeparator: '+' })).toEqual(failed('bad-regex'));
  });
});
