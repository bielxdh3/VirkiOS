// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/list/unwrap/unwrap.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { unwrapList } from './service';

describe('unwrapList function', () => {
  it('should unwrap elements correctly with symbol split', () => {
    const input = '##Hello##\n##World##';
    const result = unwrapList(
      'symbol',
      input,
      '\n',
      ' ',
      true,
      true,
      true,
      '#',
      '#'
    );
    expect(result).toBe('Hello World');
  });

  it('should unwrap elements correctly with regex split', () => {
    const input = '##Hello##||##World##';
    const result = unwrapList(
      'regex',
      input,
      '\\|\\|',
      ' ',
      true,
      true,
      true,
      '#',
      '#'
    );
    expect(result).toBe('Hello World');
  });

  it('should handle multiple levels of unwrapping', () => {
    const input = '###Hello###';
    const result = unwrapList(
      'symbol',
      input,
      '\n',
      ' ',
      true,
      true,
      true,
      '#',
      '#'
    );
    expect(result).toBe('Hello');
  });

  it('should handle single level of unwrapping', () => {
    const input = '###Hello###';
    const result = unwrapList(
      'symbol',
      input,
      '\n',
      ' ',
      true,
      false,
      true,
      '#',
      '#'
    );
    expect(result).toBe('##Hello##');
  });

  it('should delete empty items', () => {
    const input = '##Hello##\n\n##World##';
    const result = unwrapList(
      'symbol',
      input,
      '\n',
      ' ',
      true,
      true,
      true,
      '#',
      '#'
    );
    expect(result).toBe('Hello World');
  });

  it('should keep empty items if deleteEmptyItems is false', () => {
    const input = '##Hello##\n\n##World##';
    const result = unwrapList(
      'symbol',
      input,
      '\n',
      ' ',
      false,
      true,
      true,
      '#',
      '#'
    );
    expect(result).toBe('Hello  World');
  });

  it('should trim items', () => {
    const input = '##  Hello  ##\n##  World  ##';
    const result = unwrapList(
      'symbol',
      input,
      '\n',
      ' ',
      true,
      true,
      true,
      '#',
      '#'
    );
    expect(result).toBe('Hello World');
  });

  it('should handle no left or right unwrapping', () => {
    const input = 'Hello\nWorld';
    const result = unwrapList('symbol', input, '\n', ' ', true, true, true);
    expect(result).toBe('Hello World');
  });

  it('should handle mixed levels of unwrapping', () => {
    const input = '###Hello##\n#World###';
    const result = unwrapList(
      'symbol',
      input,
      '\n',
      ' ',
      true,
      true,
      true,
      '#',
      '#'
    );
    expect(result).toBe('Hello World');
  });

  it('should handle complex regex split', () => {
    const input = '##Hello##||###World###||####Test####';
    const result = unwrapList(
      'regex',
      input,
      '\\|\\|',
      ' ',
      true,
      true,
      true,
      '#',
      '#'
    );
    expect(result).toBe('Hello World Test');
  });

  it('should handle different joinSeparator', () => {
    const input = '##Hello##\n##World##';
    const result = unwrapList(
      'symbol',
      input,
      '\n',
      '-',
      true,
      true,
      true,
      '#',
      '#'
    );
    expect(result).toBe('Hello-World');
  });
});

describe('list-unwrap tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'list-unwrap')!;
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
      ['splitSeparator', 'text', '\n'],
      ['joinSeparator', 'text', '\n'],
      ['left', 'text', ''],
      ['right', 'text', ''],
      ['multiLevel', 'toggle', true],
      ['trimItems', 'toggle', true],
      ['deleteEmptyItems', 'toggle', true],
    ]);
  });

  it('run unwraps one item per line', async () => {
    expect(await run('"apple"\n"banana"', { left: '"', right: '"' })).toEqual(ok('apple\nbanana'));
  });

  it('run takes an erased separator as a line break, which the one-line field cannot show', async () => {
    expect(await run('#a\n#b', { left: '#', splitSeparator: '', joinSeparator: '' })).toEqual(ok('a\nb'));
  });

  it('run explains a broken regular expression', async () => {
    expect(await run('a', { splitOperatorType: 'regex', splitSeparator: '(' })).toEqual(failed('bad-regex'));
  });
});
