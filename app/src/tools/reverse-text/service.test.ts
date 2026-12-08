// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/reverse/reverse.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { stringReverser } from './service';

describe('stringReverser', () => {
  it('should reverse a single-line string', () => {
    expect(stringReverser('hello world', false, false, false)).toBe('dlrow olleh');
  });

  it('should reverse each line in a multi-line string', () => {
    expect(stringReverser('hello\nworld', true, false, false)).toBe('olleh\ndlrow');
  });

  it('should remove empty items if emptyItems is true', () => {
    expect(stringReverser('hello\n\nworld', true, true, false)).toBe('olleh\ndlrow');
  });

  it('should trim each line if trim is true', () => {
    expect(stringReverser('  hello  \n  world  ', true, false, true)).toBe('olleh\ndlrow');
  });

  it('should handle empty input', () => {
    expect(stringReverser('', false, false, false)).toBe('');
  });

  it('should handle blank input without error', () => {
    expect(stringReverser('   ', true, true, true)).toBe('');
  });

  it('should handle a single line with emptyItems and trim', () => {
    expect(stringReverser('  hello world  ', false, true, true)).toBe('dlrow olleh');
  });

  it('should handle a single line with emptyItems and non trim', () => {
    expect(stringReverser('  hello world  ', false, true, false)).toBe('  dlrow olleh  ');
  });

  it('should handle a multi line with emptyItems and non trim', () => {
    expect(stringReverser('  hello\n\n\n\nworld  ', true, true, false)).toBe('olleh  \n  dlrow');
  });
});

describe('reverse-text tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'reverse-text')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };

  it('uses the text template with the original options and defaults, in order', async () => {
    const { template, options } = await config();
    expect(template).toBe('texto');
    expect(options.map((o) => [o.key, o.kind, o.default])).toEqual([
      ['multiLine', 'toggle', true],
      ['emptyItems', 'toggle', false],
      ['trim', 'toggle', false],
    ]);
  });

  it('run returns the reversed text, following the options', async () => {
    const { run } = await config();
    expect(await run({ id: 'texto', text: ' ab\n\ncd' }, { multiLine: true, emptyItems: true, trim: true }, ctx))
      .toEqual({ id: 'texto', status: 'ok', text: 'ba\ndc' });
  });

  it('run accepts no text', async () => {
    const { run } = await config();
    expect(await run({ id: 'texto' }, { multiLine: true }, ctx)).toEqual({ id: 'texto', status: 'ok', text: '' });
  });
});
