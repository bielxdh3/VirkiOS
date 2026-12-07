// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/rotate/rotate.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { rotate, rotateString } from './service';

describe('rotate function', () => {
  it('rotates right correctly', () => {
    expect(rotate('abcdef', 2, true)).toBe('efabcd');
    expect(rotate('abcdef', 1, true)).toBe('fabcde');
    expect(rotate('abcdef', 6, true)).toBe('abcdef'); // full rotation
    expect(rotate('abcdef', 7, true)).toBe('fabcde'); // beyond full rotation
  });

  it('rotates left correctly', () => {
    expect(rotate('abcdef', 2, false)).toBe('cdefab');
    expect(rotate('abcdef', 1, false)).toBe('bcdefa');
    expect(rotate('abcdef', 6, false)).toBe('abcdef'); // full rotation
    expect(rotate('abcdef', 7, false)).toBe('bcdefa'); // beyond full rotation
  });

  it('handles empty string', () => {
    expect(rotate('', 2, true)).toBe('');
    expect(rotate('', 2, false)).toBe('');
  });

  it('handles single character string', () => {
    expect(rotate('a', 2, true)).toBe('a');
    expect(rotate('a', 2, false)).toBe('a');
  });
});

describe('rotateString function', () => {
  it('rotates single-line string right', () => {
    expect(rotateString('abcdef', 2, true, false)).toBe('efabcd');
  });

  it('rotates single-line string left', () => {
    expect(rotateString('abcdef', 2, false, false)).toBe('cdefab');
  });

  it('rotates multi-line string right', () => {
    const input = 'abcdef\nghijkl';
    const expected = 'efabcd\nklghij';
    expect(rotateString(input, 2, true, true)).toBe(expected);
  });

  it('rotates multi-line string left', () => {
    const input = 'abcdef\nghijkl';
    const expected = 'cdefab\nijklgh';
    expect(rotateString(input, 2, false, true)).toBe(expected);
  });

  it('handles empty string in multi-line mode', () => {
    expect(rotateString('', 2, true, true)).toBe('');
  });

  it('handles single character string in multi-line mode', () => {
    expect(rotateString('a', 2, true, true)).toBe('a');
  });

  it('handles single character string in single-line mode', () => {
    expect(rotateString('a', 2, true, false)).toBe('a');
  });

  it('handles string with multiple empty lines', () => {
    const input = 'abcdef\n\nxyz';
    const expected = 'efabcd\n\nyzx';
    expect(rotateString(input, 2, true, true)).toBe(expected);
  });
});

describe('rotate-text tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'rotate-text')!;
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
      ['step', 'number', 1],
      ['direction', 'segmented', 'right'],
      ['multiLine', 'toggle', true],
    ]);
  });

  it('run follows the options (case 1)', async () => {
    expect(await run('abcdef\nghijkl', {})).toEqual({ id: 'texto', status: 'ok', text: 'fabcde\nlghijk' });
  });

  it('run follows the options (case 2)', async () => {
    expect(await run('abcdef', { step: 2, direction: 'left', multiLine: false })).toEqual({ id: 'texto', status: 'ok', text: 'cdefab' });
  });

  it('run follows the options (case 3)', async () => {
    expect(await run('abc', { step: 0 })).toEqual({ id: 'texto', status: 'ok', text: 'cab' });
  });
});
