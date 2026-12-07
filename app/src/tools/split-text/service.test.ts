// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/split/string-split.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { compute } from './service';

describe('compute function', () => {
  it('should split by symbol', () => {
    const result = compute('symbol', 'hello world', ' ', '', 0, 0, '', '', ',');
    expect(result).toBe('hello,world');
  });

  it('should split by regex', () => {
    const result = compute(
      'regex',
      'hello1world2again',
      '',
      '\\d',
      0,
      0,
      '',
      '',
      ','
    );
    expect(result).toBe('hello,world,again');
  });

  it('should split by length', () => {
    const result = compute('length', 'helloworld', '', '', 3, 0, '', '', ',');
    expect(result).toBe('hel,low,orl,d');
  });

  it('should split into chunks', () => {
    const result = compute(
      'chunks',
      'helloworldagain',
      '',
      '',
      0,
      3,
      '[',
      ']',
      ','
    );
    expect(result).toBe('[hello],[world],[again]');
  });

  it('should return the requested number of uneven chunks', () => {
    const result = compute('chunks', 'abcdef', '', '', 0, 4, '[', ']', ',');
    expect(result).toBe('[ab],[cd],[e],[f]');
  });

  it('should handle empty input', () => {
    const result = compute('symbol', '', ' ', '', 0, 0, '', '', ',');
    expect(result).toBe('');
  });

  it('should handle length greater than text length', () => {
    const result = compute('length', 'hi', '', '', 5, 0, '', '', ',');
    expect(result).toBe('hi');
  });

  it('should handle chunks greater than text length', () => {
    expect(() => {
      compute('chunks', 'hi', '', '', 0, 5, '', '', ',');
    }).toThrow('Text length must be at least as long as the number of chunks');
  });

  it('should handle invalid length', () => {
    expect(() => {
      compute('length', 'hello', '', '', -1, 0, '', '', ',');
    }).toThrow('Length must be a positive number');
  });

  it('should handle invalid chunks', () => {
    expect(() => {
      compute('chunks', 'hello', '', '', 0, 0, '', '', ',');
    }).toThrow('Number of chunks must be a positive number');
  });
});

describe('split-text tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'split-text')!;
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
      ['splitSeparatorType', 'select', 'symbol'],
      ['symbolValue', 'text', ' '],
      ['regexValue', 'text', '/\\s+/'],
      ['lengthValue', 'number', 16],
      ['chunksValue', 'number', 4],
      ['outputSeparator', 'text', '\\n'],
      ['charBeforeChunk', 'text', ''],
      ['charAfterChunk', 'text', ''],
    ]);
  });

  it('run follows the options (case 1)', async () => {
    expect(await run('one two three', {})).toEqual({ id: 'texto', status: 'ok', text: 'one\ntwo\nthree' });
  });

  it('run follows the options (case 2)', async () => {
    expect(await run('Finding%1.65words', { splitSeparatorType: 'regex', regexValue: '[^a-zA-Z]+' })).toEqual({ id: 'texto', status: 'ok', text: 'Finding\nwords' });
  });

  it('run follows the options (case 3)', async () => {
    expect(await run('abcdef', { splitSeparatorType: 'length', lengthValue: 4, outputSeparator: '...' })).toEqual({ id: 'texto', status: 'ok', text: 'abcd...ef' });
  });

  it('run follows the options (case 4)', async () => {
    expect(await run('abcdef', { splitSeparatorType: 'chunks', chunksValue: 2, outputSeparator: ',', charBeforeChunk: '[', charAfterChunk: ']' })).toEqual({ id: 'texto', status: 'ok', text: '[abc],[def]' });
  });

  it('explains the failure as invalid-length', async () => {
    const result = await run('abc', { splitSeparatorType: 'length', lengthValue: null });
    expect(result).toMatchObject({ status: 'error', error: { code: 'invalid-length' } });
    expect((await config()).errors).toContain('invalid-length');
  });

  it('explains the failure as invalid-chunks', async () => {
    const result = await run('abc', { splitSeparatorType: 'chunks', chunksValue: 0 });
    expect(result).toMatchObject({ status: 'error', error: { code: 'invalid-chunks' } });
    expect((await config()).errors).toContain('invalid-chunks');
  });

  it('explains the failure as text-too-short', async () => {
    const result = await run('abc', { splitSeparatorType: 'chunks', chunksValue: 9 });
    expect(result).toMatchObject({ status: 'error', error: { code: 'text-too-short' } });
    expect((await config()).errors).toContain('text-too-short');
  });

  it('explains the failure as invalid-regex', async () => {
    const result = await run('abc', { splitSeparatorType: 'regex', regexValue: '(' });
    expect(result).toMatchObject({ status: 'error', error: { code: 'invalid-regex' } });
    expect((await config()).errors).toContain('invalid-regex');
  });
});
