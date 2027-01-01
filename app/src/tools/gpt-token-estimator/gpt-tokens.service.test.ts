import { describe, expect, it, vi } from 'vitest';

vi.mock('@/plugins/i18n.plugin', () => ({
  translate: (key: string) => key,
}));

import { GPTTokens } from './gpt-tokens.service';

describe('GPTTokens', () => {
  it('treats an empty tools array as no tools when totaling tokens', () => {
    const tokens = new GPTTokens({
      model: 'gpt-3.5-turbo-1106',
      messages: [{ role: 'user', content: 'hello world' }],
      tools: [],
    });

    expect(tokens.promptUsedTokens).toBe(9);
    expect(tokens.completionUsedTokens).toBe(0);
    expect(tokens.usedTokens).toBe(9);
  });

  it('counts the assistant completion separately from the prompt', () => {
    const tokens = new GPTTokens({
      model: 'gpt-3.5-turbo-1106',
      messages: [
        { role: 'user', content: 'hello' },
        { role: 'assistant', content: 'hello world' },
      ],
    });

    expect(tokens.promptUsedTokens).toBe(8);
    expect(tokens.completionUsedTokens).toBe(2);
    expect(tokens.usedTokens).toBe(10);
  });

  it('rejects invalid token values while decoding', () => {
    expect(GPTTokens.decode('gpt-3.5-turbo-1106', [15339, 1917])).toBe('hello world');
    expect(() => GPTTokens.decode('gpt-3.5-turbo-1106', [Number.NaN])).toThrow('Invalid tokens');
    expect(() => GPTTokens.decode('gpt-3.5-turbo-1106', [-1])).toThrow('Invalid tokens');
    expect(() => GPTTokens.decode('gpt-3.5-turbo-1106', [1.5])).toThrow('Invalid tokens');
  });
});