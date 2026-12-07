// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/repeat/repeatText.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { repeatText } from './service';
import { initialValues } from './service';

describe('repeatText function', () => {
  it('should repeat the letter correctly', () => {
    const text = 'i';
    const repeatAmount = '5';
    const result = repeatText({ ...initialValues, repeatAmount }, text);
    expect(result).toBe('iiiii');
  });

  it('should repeat the word correctly', () => {
    const text = 'hello';
    const repeatAmount = '3';
    const result = repeatText({ ...initialValues, repeatAmount }, text);
    expect(result).toBe('hellohellohello');
  });

  it('should repeat the word with a space delimiter correctly', () => {
    const text = 'word';
    const repeatAmount = '3';
    const delimiter = ' ';
    const result = repeatText(
      { ...initialValues, repeatAmount, delimiter },
      text
    );
    expect(result).toBe('word word word');
  });

  it('should repeat the word with a space and a comma delimiter correctly', () => {
    const text = 'test';
    const repeatAmount = '3';
    const delimiter = ', ';
    const result = repeatText(
      { ...initialValues, repeatAmount, delimiter },
      text
    );
    expect(result).toBe('test, test, test');
  });

  it('Should not repeat text if repeatAmount is zero', () => {
    const text = 'something';
    const repeatAmount = '0';
    const result = repeatText({ ...initialValues, repeatAmount }, text);
    expect(result).toBe('');
  });

  it('Should not repeat text if repeatAmount is not entered', () => {
    const text = 'something';
    const repeatAmount = '';
    const result = repeatText({ ...initialValues, repeatAmount }, text);
    expect(result).toBe('');
  });
});

describe('repeat-text tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'repeat-text')!;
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
      ['repeatAmount', 'number', 5],
      ['delimiter', 'text', ''],
    ]);
  });

  it('run follows the options (case 1)', async () => {
    expect(await run('Hello! ', {})).toEqual({ id: 'texto', status: 'ok', text: 'Hello! Hello! Hello! Hello! Hello! ' });
  });

  it('run follows the options (case 2)', async () => {
    expect(await run('Good job', { repeatAmount: 3, delimiter: ', ' })).toEqual({ id: 'texto', status: 'ok', text: 'Good job, Good job, Good job' });
  });

  it('run follows the options (case 3)', async () => {
    expect(await run('42', { repeatAmount: 2, delimiter: '\\n' })).toEqual({ id: 'texto', status: 'ok', text: '42\n42' });
  });

  it('run follows the options (case 4)', async () => {
    expect(await run('42', { repeatAmount: null })).toEqual({ id: 'texto', status: 'ok', text: '' });
  });

  it('explains the failure as too-big', async () => {
    const result = await run('x', { repeatAmount: 1e10 });
    expect(result).toMatchObject({ status: 'error', error: { code: 'too-big' } });
    expect((await config()).errors).toContain('too-big');
  });
});
