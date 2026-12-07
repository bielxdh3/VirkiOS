// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/create-palindrome/create-palindrome.service.test.ts
import { describe, expect, it, test } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { createPalindrome, createPalindromeList } from './service';

describe('createPalindrome', () => {
  test('should create palindrome by reversing the entire string', () => {
    const input = 'hello';
    const result = createPalindrome(input, true);
    expect(result).toBe('helloolleh');
  });

  test('should create palindrome by reversing the string excluding the last character', () => {
    const input = 'hello';
    const result = createPalindrome(input, false);
    expect(result).toBe('hellolleh');
  });

  test('should return an empty string if input is empty', () => {
    const input = '';
    const result = createPalindrome(input, true);
    expect(result).toBe('');
  });
});

describe('createPalindromeList', () => {
  test('should create palindrome for single-line input', () => {
    const input = 'hello';
    const result = createPalindromeList(input, true, false);
    expect(result).toBe('helloolleh');
  });

  test('should create palindrome for single-line input considering trailing spaces', () => {
    const input = 'hello ';
    const result = createPalindromeList(input, true, false);
    expect(result).toBe('hello  olleh');
  });

  test('should create palindrome for single-line input ignoring trailing spaces if lastChar is set to false', () => {
    const input = 'hello ';
    const result = createPalindromeList(input, true, false);
    expect(result).toBe('hello  olleh');
  });

  test('should create palindrome for multi-line input', () => {
    const input = 'hello\nworld';
    const result = createPalindromeList(input, true, true);
    expect(result).toBe('helloolleh\nworlddlrow');
  });

  test('should create palindrome for no multi-line input', () => {
    const input = 'hello\nworld\n';
    const result = createPalindromeList(input, true, false);
    expect(result).toBe('hello\nworld\n\ndlrow\nolleh');
  });

  test('should handle multi-line input with lastChar set to false', () => {
    const input = 'hello\nworld';
    const result = createPalindromeList(input, false, true);
    expect(result).toBe('hellolleh\nworldlrow');
  });

  test('should return an empty string if input is empty', () => {
    const input = '';
    const result = createPalindromeList(input, true, false);
    expect(result).toBe('');
  });
});

describe('create-palindrome tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'create-palindrome')!;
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
      ['lastChar', 'toggle', true],
      ['multiLine', 'toggle', false],
    ]);
  });

  it('run follows the options (case 1)', async () => {
    expect(await run('level', {})).toEqual({ id: 'texto', status: 'ok', text: 'levellevel' });
  });

  it('run follows the options (case 2)', async () => {
    expect(await run('radar', { lastChar: false })).toEqual({ id: 'texto', status: 'ok', text: 'radaradar' });
  });

  it('run follows the options (case 3)', async () => {
    expect(await run('mom\ndad\nwow', { multiLine: true })).toEqual({ id: 'texto', status: 'ok', text: 'mommom\ndaddad\nwowwow' });
  });
});
