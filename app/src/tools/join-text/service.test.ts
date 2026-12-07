// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/join/string-join.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { mergeText } from './service';

describe('mergeText', () => {
  it('should merge lines with default settings (delete blank lines, delete trailing spaces, join with empty string)', () => {
    const input = 'line1  \n  \nline2\nline3  \n\nline4';
    const expected = 'line1line2line3line4';
    expect(mergeText(input)).toBe(expected);
  });

  it('should merge lines and preserve blank lines when deleteBlankLines is false', () => {
    const input = 'line1  \n  \nline2\nline3  \n\nline4';
    const expected = 'line1line2line3line4';
    expect(mergeText(input, false, true, '')).toBe(expected);
  });

  it('should merge lines and preserve trailing spaces when deleteTrailingSpaces is false', () => {
    const input = 'line1  \n  \nline2\nline3  \n\nline4';
    const expected = 'line1  line2line3  line4';
    expect(mergeText(input, true, false)).toBe(expected);
  });

  it('should merge lines, preserve blank lines and trailing spaces when both deleteBlankLines and deleteTrailingSpaces are false', () => {
    const input = 'line1  \n  \nline2\nline3  \n\nline4';
    const expected = 'line1    line2line3  line4';
    expect(mergeText(input, false, false)).toBe(expected);
  });

  it('should merge lines with a specified joinCharacter', () => {
    const input = 'line1  \n  \nline2\nline3  \n\nline4';
    const expected = 'line1 line2 line3 line4';
    expect(mergeText(input, true, true, ' ')).toBe(expected);
  });

  it('should handle empty input', () => {
    const input = '';
    const expected = '';
    expect(mergeText(input)).toBe(expected);
  });

  it('should handle input with only blank lines', () => {
    const input = '  \n  \n\n';
    const expected = '';
    expect(mergeText(input)).toBe(expected);
  });

  it('should handle input with only trailing spaces', () => {
    const input = 'line1  \nline2  \nline3  ';
    const expected = 'line1line2line3';
    expect(mergeText(input)).toBe(expected);
  });

  it('should handle single line input', () => {
    const input = 'single line';
    const expected = 'single line';
    expect(mergeText(input)).toBe(expected);
  });

  it('should join lines with new line character when joinCharacter is set to "\\n"', () => {
    const input = 'line1  \n  \nline2\nline3  \n\nline4';
    const expected = 'line1\nline2\nline3\nline4';
    expect(mergeText(input, true, true, '\n')).toBe(expected);
  });
});

describe('join-text tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'join-text')!;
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
      ['joinCharacter', 'text', ''],
      ['deleteBlank', 'toggle', true],
      ['deleteTrailing', 'toggle', true],
    ]);
  });

  it('run follows the options (case 1)', async () => {
    expect(await run('computer\nmemory\nmouse', { joinCharacter: ', ' })).toEqual({ id: 'texto', status: 'ok', text: 'computer, memory, mouse' });
  });

  it('run follows the options (case 2)', async () => {
    expect(await run('a  \n\nb', {})).toEqual({ id: 'texto', status: 'ok', text: 'ab' });
  });

  it('run follows the options (case 3)', async () => {
    expect(await run('a\nb', { joinCharacter: '\\n' })).toEqual({ id: 'texto', status: 'ok', text: 'a\nb' });
  });

  it('run follows the options (case 4)', async () => {
    expect(await run('a\\nb', {})).toEqual({ id: 'texto', status: 'ok', text: 'a\\nb' });
  });
});
