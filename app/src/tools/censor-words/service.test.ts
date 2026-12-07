// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/censor/index.tsx (exampleCards)
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { censorText } from './service';

const options = { wordsToCensor: '', censoredBySymbol: true, censorSymbol: '█', eachLetter: true, censorWord: 'CENSORED' };

describe('censorText', () => {
  it('masks a word with one symbol', () => {
    expect(censorText('you have a motivated idiot.', { ...options, wordsToCensor: 'idiot', censorSymbol: '☺', eachLetter: false }))
      .toBe('you have a motivated ☺.');
  });

  it('masks each letter of several words', () => {
    expect(censorText('the color of blood, an evil, into darkness, curses', { ...options, wordsToCensor: 'blood\nevil\ndarkness\ncurses' }))
      .toBe('the color of █████, an ████, into ████████, ██████');
  });

  it('replaces by a word, ignoring case', () => {
    expect(censorText('John or "john"', { ...options, censoredBySymbol: false, wordsToCensor: 'john', censorWord: 'Agent 007' }))
      .toBe('Agent 007 or "Agent 007"');
  });
});

describe('censor-words tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'censor-words')!;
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
      ['wordsToCensor', 'textarea', ''],
      ['censoredBySymbol', 'toggle', true],
      ['censorSymbol', 'text', '█'],
      ['eachLetter', 'toggle', true],
      ['censorWord', 'text', 'CENSORED'],
    ]);
  });

  it('run follows the options (case 1)', async () => {
    expect(await run('If you have an idiot and you motivate him', { wordsToCensor: 'idiot', censorSymbol: '☺', eachLetter: false })).toEqual({ id: 'texto', status: 'ok', text: 'If you have an ☺ and you motivate him' });
  });

  it('run follows the options (case 2)', async () => {
    expect(await run('blood and evil', { wordsToCensor: 'blood\nevil' })).toEqual({ id: 'texto', status: 'ok', text: '█████ and ████' });
  });

  it('run follows the options (case 3)', async () => {
    expect(await run('My name is John, or john', { censoredBySymbol: false, wordsToCensor: 'john', censorWord: 'Agent 007' })).toEqual({ id: 'texto', status: 'ok', text: 'My name is Agent 007, or Agent 007' });
  });

  it('run follows the options (case 4)', async () => {
    expect(await run('nothing to hide', {})).toEqual({ id: 'texto', status: 'ok', text: 'nothing to hide' });
  });

  it('explains the failure as invalid-symbol', async () => {
    const result = await run('abc', { wordsToCensor: 'abc', censorSymbol: 'x' });
    expect(result).toMatchObject({ status: 'error', error: { code: 'invalid-symbol' } });
    expect((await config()).errors).toContain('invalid-symbol');
  });
});
