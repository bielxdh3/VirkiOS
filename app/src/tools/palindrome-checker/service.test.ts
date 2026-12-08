// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/palindrome/palindrome.service.test.ts
import { describe, expect, it, test } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { palindromeList } from './service';

describe('palindromeList', () => {
  test('should return true for single character words', () => {
    const input = 'a|b|c';
    const separator = '|';
    const result = palindromeList('symbol', input, separator);
    expect(result).toBe('true|true|true');
  });

  test('should return false for non-palindromes', () => {
    const input = 'hello|world';
    const separator = '|';
    const result = palindromeList('symbol', input, separator);
    expect(result).toBe('false|false');
  });

  test('should split using regex', () => {
    const input = 'racecar,abba,hello';
    const separator = ',';
    const result = palindromeList('regex', input, separator);
    expect(result).toBe('true,true,false');
  });

  test('should return empty string for empty input', () => {
    const input = '';
    const separator = '|';
    const result = palindromeList('symbol', input, separator);
    expect(result).toBe('');
  });

  test('should split using custom separator', () => {
    const input = 'racecar;abba;hello';
    const separator = ';';
    const result = palindromeList('symbol', input, separator);
    expect(result).toBe('true;true;false');
  });

  test('should handle leading and trailing spaces', () => {
    const input = ' racecar | abba | hello ';
    const separator = '|';
    const result = palindromeList('symbol', input, separator);
    expect(result).toBe('true|true|false');
  });

  test('should handle multilines checking with trimming', () => {
    const input = ' racecar  \n    abba \n  hello ';
    const separator = '\n';
    const result = palindromeList('symbol', input, separator);
    expect(result).toBe('true\ntrue\nfalse');
  });

  test('should handle empty strings in input', () => {
    const input = 'racecar||hello';
    const separator = '|';
    const result = palindromeList('symbol', input, separator);
    expect(result).toBe('true|true|false');
  });
});

describe('palindrome-checker tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'palindrome-checker')!;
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
      ['splitOperatorType', 'segmented', 'symbol'],
      ['symbolValue', 'text', ' '],
      ['regexValue', 'text', '\\s+'],
    ]);
  });

  it('runs while typing', async () => {
    expect((await config()).live).toBe(true);
  });

  it('run follows the options (case 1)', async () => {
    expect(await run('radar level hello anna', {})).toEqual({ id: 'texto', status: 'ok', text: 'true true false true' });
  });

  it('run follows the options (case 2)', async () => {
    expect(await run('mom,dad,wow,test', { symbolValue: ',' })).toEqual({ id: 'texto', status: 'ok', text: 'true,true,true,false' });
  });

  it('run follows the options (case 3)', async () => {
    expect(await run('level  madam   test', { splitOperatorType: 'regex' })).toEqual({ id: 'texto', status: 'ok', text: 'true\\s+true\\s+false' });
  });

  it('explains the failure as invalid-regex', async () => {
    const result = await run('abc', { splitOperatorType: 'regex', regexValue: '(' });
    expect(result).toMatchObject({ status: 'error', error: { code: 'invalid-regex' } });
    expect((await config()).errors).toContain('invalid-regex');
  });
});
