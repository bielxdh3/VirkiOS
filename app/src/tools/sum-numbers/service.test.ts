// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/number/sum/sum.service.test.ts
import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { migratePath } from '@/virki/omni/migrated';
import { compute } from './service';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';

describe('compute function', () => {
  it('should correctly sum numbers in smart extraction mode', () => {
    const input = 'The 2 cats have 4 and 7 kittens';
    const result = compute(input, 'smart', false, ',');
    expect(result).toBe('13');
  });

  it('should correctly sum numbers with custom delimiter', () => {
    const input = '2,4,7';
    const result = compute(input, 'delimiter', false, ',');
    expect(result).toBe('13');
  });

  it('should return running sum in smart extraction mode', () => {
    const input = 'The 2 cats have 4 and 7 kittens';
    const result = compute(input, 'smart', true, ',');
    expect(result).toBe('2\n6\n13\n');
  });

  it('should return running sum with custom delimiter', () => {
    const input = '2,4,7';
    const result = compute(input, 'delimiter', true, ',');
    expect(result).toBe('2\n6\n13\n');
  });

  it('should handle empty input gracefully in smart mode', () => {
    const input = '';
    const result = compute(input, 'smart', false, ',');
    expect(result).toBe('0');
  });

  it('should handle empty input gracefully in delimiter mode', () => {
    const input = '';
    const result = compute(input, 'delimiter', false, ',');
    expect(result).toBe('0');
  });

  it('should handle input with no numbers in smart mode', () => {
    const input = 'There are no numbers here';
    const result = compute(input, 'smart', false, ',');
    expect(result).toBe('0');
  });

  it('should handle input with no numbers in delimiter mode', () => {
    const input = 'a,b,c';
    const result = compute(input, 'delimiter', false, ',');
    expect(result).toBe('0');
  });

  it('should ignore non-numeric parts in delimiter mode', () => {
    const input = '2,a,4,b,7';
    const result = compute(input, 'delimiter', false, ',');
    expect(result).toBe('13');
  });

  it('should handle different separators', () => {
    const input = '2;4;7';
    const result = compute(input, 'delimiter', false, ';');
    expect(result).toBe('13');
  });

  it('should treat a literal \\n separator as a real line break (multiline sum)', () => {
    const input = '1\n2\n4';
    const result = compute(input, 'delimiter', false, '\\n');
    expect(result).toBe('7');
  });

  it('should return running sum with a literal \\n separator', () => {
    const input = '1\n2\n4';
    const result = compute(input, 'delimiter', true, '\\n');
    expect(result).toBe('1\n3\n7\n');
  });
});

describe('sum-numbers tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'sum-numbers')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const shape = async () => (await config()).options.map((o) => [o.key, o.kind, o.default]);

  it('replaces the OmniTools menu entry', () => {
    expect(migratePath('/omni/number/sum')).toBe('/sum-numbers');
  });

  it('is a text tool with the original options and defaults', async () => {
    expect(await config()).toMatchObject({ template: 'texto', category: 'Maths' });
    expect(await shape()).toEqual([
      ['extractionType', 'segmented', 'smart'],
      ['separator', 'text', '\\n'],
      ['printRunningSum', 'toggle', false],
    ]);
  });

  it('run sums following the options', async () => {
    const { run } = await config();
    const opts = { extractionType: 'delimiter', separator: ';', printRunningSum: false };
    expect(await run({ id: 'texto', text: '2;4;7' }, opts, ctx)).toEqual({ id: 'texto', status: 'ok', text: '13' });
  });

  it('run gives an empty result for empty and blank text', async () => {
    const { run } = await config();
    for (const text of ['', '   ']) {
      expect(await run({ id: 'texto', text }, { extractionType: 'smart', separator: '\\n', printRunningSum: false }, ctx))
        .toEqual({ id: 'texto', status: 'ok', text: '' });
    }
  });
});

describe('sum-numbers texts warn about the comma', () => {
  const { t, setLocaleMessage } = createI18n({ legacy: false, locale: 'en' }).global;
  setLocaleMessage('en', en);
  setLocaleMessage('pt', pt);
  const text = (locale: string, key: string) => t(`tools.sum-numbers.${key}`, 1, { locale });

  it('a comma decimal is not read as a decimal in either mode (kept from the original)', () => {
    expect(compute('10,50\n5,25', 'smart', false, '\n')).toBe('90');
    expect(compute('10,50\n5,25', 'delimiter', false, '\n')).toBe('0');
  });

  it.each(['pt', 'en'])('%s: both modes and the placeholder say so', (locale) => {
    expect(text(locale, 'options.extractionType.hints.smart')).toContain('10.50');
    expect(text(locale, 'options.extractionType.hints.smart')).toContain('10,50');
    expect(text(locale, 'options.extractionType.hints.delimiter')).toContain('10,50');
    expect(text(locale, 'input.placeholder')).toContain('10.50');
  });
});
