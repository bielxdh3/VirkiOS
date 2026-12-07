// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/list/wrap/wrap.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { type SplitOperatorType, wrapList } from './service';

describe('wrap function', () => {
  it('should return the same input if no left and right are blanked', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ', ';
    const deleteEmptyItems = false;

    const result = wrapList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      deleteEmptyItems
    );

    expect(result).toBe('apple, pineaple, lemon, orange, mango');
  });

  it('should append to left if defined', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ', ';
    const left = 'the ';
    const deleteEmptyItems = false;

    const result = wrapList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      deleteEmptyItems,
      left
    );

    expect(result).toBe(
      'the apple, the pineaple, the lemon, the orange, the mango'
    );
  });

  it('should append to right if defined', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ', ';
    const left = '';
    const right = 'z';
    const deleteEmptyItems = false;

    const result = wrapList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      deleteEmptyItems,
      left,
      right
    );

    expect(result).toBe('applez, pineaplez, lemonz, orangez, mangoz');
  });

  it('should append to both side if both defined', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ', ';
    const deleteEmptyItems = false;
    const left = 'K';
    const right = 'z';

    const result = wrapList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      deleteEmptyItems,
      left,
      right
    );

    expect(result).toBe('Kapplez, Kpineaplez, Klemonz, Korangez, Kmangoz');
  });

  it('should append to both side if both defined and not delete empty items', () => {
    const input: string = 'apple, pineaple, lemon, orange, mango, ';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ', ';
    const deleteEmptyItems = false;
    const left = 'K';
    const right = 'z';

    const result = wrapList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      deleteEmptyItems,
      left,
      right
    );

    expect(result).toBe('Kapplez, Kpineaplez, Klemonz, Korangez, Kmangoz, Kz');
  });

  it('should append to both side if both defined and delete empty items', () => {
    const input: string = 'apple, pineaple, lemon, , orange, mango';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ', ';
    const joinSeparator = ', ';
    const deleteEmptyItems = true;
    const left = 'K';
    const right = 'z';

    const result = wrapList(
      splitOperatorType,
      input,
      splitSeparator,
      joinSeparator,
      deleteEmptyItems,
      left,
      right
    );

    expect(result).toBe('Kapplez, Kpineaplez, Klemonz, Korangez, Kmangoz');
  });
});

describe('list-wrap tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'list-wrap')!;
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
      ['deleteEmptyItems', 'toggle', true],
      ['left', 'text', '"'],
      ['right', 'text', '"'],
    ]);
  });

  it('run wraps with the defaults', async () => {
    expect(await run('apple,banana,,orange')).toEqual(ok('"apple","banana","orange"'));
  });

  it('run explains a broken regular expression', async () => {
    expect(await run('a', { splitOperatorType: 'regex', splitSeparator: '(' })).toEqual(failed('bad-regex'));
  });
});
