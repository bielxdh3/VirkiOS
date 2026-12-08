// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/truncate/truncateText.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { truncateText } from './service';
import { initialValues } from './service';

describe('repeatText function (normal mode)', () => {
  const text =
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.';

  it('should truncate the text correctly on the right side', () => {
    const maxLength = '30';
    const result = truncateText({ ...initialValues, maxLength }, text);
    expect(result).toBe('Lorem ipsum dolor sit amet, co');
  });

  it('should truncate the text correctly on the left side', () => {
    const maxLength = '30';
    const truncationSide = 'left';
    const result = truncateText(
      { ...initialValues, maxLength, truncationSide },
      text
    );
    expect(result).toBe('labore et dolore magna aliqua.');
  });

  it('should return empty text when truncating from the left to zero characters', () => {
    const result = truncateText(
      { ...initialValues, maxLength: '0', truncationSide: 'left' },
      text
    );
    expect(result).toBe('');
  });

  it('should truncate the text and add the indicator correctly on the right side', () => {
    const maxLength = '24';
    const addIndicator = true;
    const indicator = '...';
    const result = truncateText(
      { ...initialValues, maxLength, addIndicator, indicator },
      text
    );
    expect(result).toBe('Lorem ipsum dolor sit...');
  });

  it('should truncate the text and add the indicator correctly on the left side', () => {
    const maxLength = '23';
    const truncationSide = 'left';
    const addIndicator = true;
    const indicator = '...';
    const result = truncateText(
      { ...initialValues, maxLength, truncationSide, addIndicator, indicator },
      text
    );
    expect(result).toBe('...dolore magna aliqua.');
  });

  it('should throw an error if maxLength is less than zero', () => {
    const maxLength = '-1';
    expect(() =>
      truncateText({ ...initialValues, maxLength }, text)
    ).toThrowError('Length value cannot be negative');
  });

  it('should throw an error if the indicator length is greater than the truncate length', () => {
    const maxLength = '10';
    const addIndicator = true;
    const indicator = '.'.repeat(11);
    expect(() =>
      truncateText(
        { ...initialValues, maxLength, addIndicator, indicator },
        text
      )
    ).toThrowError('Indicator length is greater than truncation length');
  });
});

describe('repeatText function (line by line mode)', () => {
  const text = `
Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.
Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.`;
  const maxLength = '45';

  it('should truncate the multi-line text correctly on the right side', () => {
    const lineByLine = true;
    const result = truncateText(
      { ...initialValues, maxLength, lineByLine },
      text
    );
    expect(result).toBe(`
Lorem ipsum dolor sit amet, consectetur adipi
Ut enim ad minim veniam, quis nostrud exercit
Duis aute irure dolor in reprehenderit in vol`);
  });

  it('should truncate the multi-line text correctly on the left side', () => {
    const truncationSide = 'left';
    const lineByLine = true;
    const result = truncateText(
      { ...initialValues, maxLength, truncationSide, lineByLine },
      text
    );
    expect(result).toBe(`
 incididunt ut labore et dolore magna aliqua.
oris nisi ut aliquip ex ea commodo consequat.
 esse cillum dolore eu fugiat nulla pariatur.`);
  });

  it('should truncate the multi-line and add the indicator text correctly on the right side', () => {
    const lineByLine = true;
    const addIndicator = true;
    const indicator = '...';
    const result = truncateText(
      { ...initialValues, maxLength, lineByLine, addIndicator, indicator },
      text
    );
    expect(result).toBe(`
Lorem ipsum dolor sit amet, consectetur ad...
Ut enim ad minim veniam, quis nostrud exer...
Duis aute irure dolor in reprehenderit in ...`);
  });

  it('should truncate the multi-line and add the indicator text correctly on the left side', () => {
    const lineByLine = true;
    const truncationSide = 'left';
    const addIndicator = true;
    const indicator = '...';
    const result = truncateText(
      {
        ...initialValues,
        maxLength,
        truncationSide,
        lineByLine,
        addIndicator,
        indicator
      },
      text
    );
    expect(result).toBe(`
...cididunt ut labore et dolore magna aliqua.
...s nisi ut aliquip ex ea commodo consequat.
...se cillum dolore eu fugiat nulla pariatur.`);
  });
});

describe('truncate-text tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'truncate-text')!;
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
      ['truncationSide', 'segmented', 'right'],
      ['maxLength', 'number', 15],
      ['lineByLine', 'toggle', false],
      ['addIndicator', 'toggle', false],
      ['indicator', 'text', ''],
    ]);
  });

  it('run follows the options (case 1)', async () => {
    expect(await run('Lorem ipsum dolor sit amet, consectetur adipiscing elit.', { maxLength: 20, addIndicator: true, indicator: '...' })).toEqual({ id: 'texto', status: 'ok', text: 'Lorem ipsum dolor...' });
  });

  it('run follows the options (case 2)', async () => {
    expect(await run('abcdef\nghijkl', { maxLength: 2, lineByLine: true, truncationSide: 'left' })).toEqual({ id: 'texto', status: 'ok', text: 'ef\nkl' });
  });

  it('run follows the options (case 3)', async () => {
    expect(await run('abc', { maxLength: null })).toEqual({ id: 'texto', status: 'ok', text: '' });
  });

  it('explains the failure as negative-length', async () => {
    const result = await run('abc', { maxLength: -1 });
    expect(result).toMatchObject({ status: 'error', error: { code: 'negative-length' } });
    expect((await config()).errors).toContain('negative-length');
  });

  it('explains the failure as indicator-too-long', async () => {
    const result = await run('abcdef', { maxLength: 2, addIndicator: true, indicator: '...' });
    expect(result).toMatchObject({ status: 'error', error: { code: 'indicator-too-long' } });
    expect((await config()).errors).toContain('indicator-too-long');
  });
});
