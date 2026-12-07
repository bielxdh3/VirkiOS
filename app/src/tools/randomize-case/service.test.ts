// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/randomize-case/randomize-case.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { randomizeCase } from './service';

describe('randomizeCase', () => {
  it('should randomize the case of each character in the string', () => {
    const input = 'hello world';
    const result = randomizeCase(input);

    // Ensure the output length is the same
    expect(result).toHaveLength(input.length);

    // Ensure each character in the input string appears in the result
    for (let i = 0; i < input.length; i++) {
      const inputChar = input[i];
      const allowed = /[a-zA-Z]/.test(inputChar) ? [inputChar.toLowerCase(), inputChar.toUpperCase()] : [inputChar];
      expect(allowed).toContain(result[i]);
    }
  });

  it('should handle an empty string', () => {
    const input = '';
    const result = randomizeCase(input);
    expect(result).toBe('');
  });

  it('should handle a string with numbers and symbols', () => {
    const input = '123 hello! @world';
    const result = randomizeCase(input);

    // Ensure the output length is the same
    expect(result).toHaveLength(input.length);

    // Ensure numbers and symbols remain unchanged
    const kept = result.split('').map((char, i) => (/[a-zA-Z]/.test(input[i]) ? input[i] : char));
    expect(kept.join('')).toBe(input);
  });
});

describe('randomize-case tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'randomize-case')!;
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

  it('changes only the case', async () => {
    const { status, text } = await run('Hello, World 123!');
    expect(status).toBe('ok');
    expect(text!.toLowerCase()).toBe('hello, world 123!');
  });
});
