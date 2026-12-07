// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/rot13/rot13.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { rot13 } from './service';

describe('rot13', () => {
  it('should encode a simple string using ROT13', () => {
    const input = 'hello';
    const result = rot13(input);
    expect(result).toBe('uryyb');
  });

  it('should decode a ROT13 encoded string', () => {
    const input = 'uryyb';
    const result = rot13(input);
    expect(result).toBe('hello');
  });

  it('should handle uppercase letters correctly', () => {
    const input = 'HELLO';
    const result = rot13(input);
    expect(result).toBe('URYYB');
  });

  it('should handle mixed case letters correctly', () => {
    const input = 'HelloWorld';
    const result = rot13(input);
    expect(result).toBe('UryybJbeyq');
  });

  it('should handle non-alphabetic characters correctly', () => {
    const input = 'Hello, World!';
    const result = rot13(input);
    expect(result).toBe('Uryyb, Jbeyq!');
  });

  it('should handle an empty string', () => {
    const input = '';
    const result = rot13(input);
    expect(result).toBe('');
  });

  it('should handle a string with numbers correctly', () => {
    const input = '1234';
    const result = rot13(input);
    expect(result).toBe('1234');
  });

  it('should handle a string with symbols correctly', () => {
    const input = '!@#$%^&*()_+-=';
    const result = rot13(input);
    expect(result).toBe('!@#$%^&*()_+-=');
  });

  it('should handle a string with mixed characters correctly', () => {
    const input = 'Hello, World! 123';
    const result = rot13(input);
    expect(result).toBe('Uryyb, Jbeyq! 123');
  });
});

describe('rot13 tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'rot13')!;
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
    expect(options.map((o) => [o.key, o.kind, o.default])).toEqual([]);
  });

  it('run follows the options (case 1)', async () => {
    expect(await run('Hello, World!', {})).toEqual({ id: 'texto', status: 'ok', text: 'Uryyb, Jbeyq!' });
  });
});
