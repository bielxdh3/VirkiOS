// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/number/number-to-words/number-to-words.service.test.ts
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { migratePath } from '@/virki/omni/migrated';
import { numberToWords } from './service';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';

const locale = vi.hoisted(() => ({ current: 'en' }));
vi.mock('@/plugins/i18n.plugin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/plugins/i18n.plugin')>()),
  getCurrentLocale: () => locale.current,
}));

describe('numberToWords', () => {
  it('converts zero', () => {
    expect(numberToWords('0', { uppercase: false, useAnd: true })).toBe('Zero');
  });

  it('converts single-digit numbers', () => {
    expect(numberToWords('7', { uppercase: false, useAnd: true })).toBe(
      'Seven'
    );
  });

  it('converts teens', () => {
    expect(numberToWords('15', { uppercase: false, useAnd: true })).toBe(
      'Fifteen'
    );
  });

  it('converts tens', () => {
    expect(numberToWords('42', { uppercase: false, useAnd: true })).toBe(
      'Forty Two'
    );
  });

  it('converts exact tens', () => {
    expect(numberToWords('40', { uppercase: false, useAnd: true })).toBe(
      'Forty'
    );
  });

  it('converts hundreds with "and"', () => {
    expect(numberToWords('123', { uppercase: false, useAnd: true })).toBe(
      'One Hundred And Twenty Three'
    );
  });

  it('omits "and" when option is disabled', () => {
    expect(numberToWords('123', { uppercase: false, useAnd: false })).toBe(
      'One Hundred Twenty Three'
    );
  });

  it('converts large numbers', () => {
    expect(numberToWords('1234567', { uppercase: false, useAnd: true })).toBe(
      'One Million Two Hundred And Thirty Four Thousand Five Hundred And Sixty Seven'
    );
  });

  it('handles zero groups within large numbers', () => {
    expect(numberToWords('1000001', { uppercase: false, useAnd: true })).toBe(
      'One Million And One'
    );
  });

  it('converts decimal numbers', () => {
    expect(numberToWords('3.14', { uppercase: false, useAnd: true })).toBe(
      'Three Point Fourteen'
    );
  });

  it('trims trailing zeros in the fraction', () => {
    expect(numberToWords('2.50', { uppercase: false, useAnd: true })).toBe(
      'Two Point Five'
    );
  });

  it('converts negative numbers', () => {
    expect(numberToWords('-7', { uppercase: false, useAnd: true })).toBe(
      'Minus Seven'
    );
  });

  it('uppercases the output when enabled', () => {
    expect(numberToWords('123', { uppercase: true, useAnd: true })).toBe(
      'ONE HUNDRED AND TWENTY THREE'
    );
  });

  it('processes multiple lines independently', () => {
    const input = '1\n2\n3';
    expect(numberToWords(input, { uppercase: false, useAnd: true })).toBe(
      'One\nTwo\nThree'
    );
  });

  it('preserves empty lines', () => {
    const input = '5\n\n10';
    expect(numberToWords(input, { uppercase: false, useAnd: true })).toBe(
      'Five\n\nTen'
    );
  });

  it('returns empty string for empty input', () => {
    expect(numberToWords('', { uppercase: false, useAnd: true })).toBe('');
  });

  it('returns empty string for non-numeric input', () => {
    expect(numberToWords('hello', { uppercase: false, useAnd: true })).toBe('');
  });

  it('supports a leading decimal point', () => {
    expect(numberToWords('.25', { uppercase: false, useAnd: true })).toBe(
      'Zero Point Twenty Five'
    );
  });

  it('supports a trailing decimal point', () => {
    expect(numberToWords('5.', { uppercase: false, useAnd: true })).toBe(
      'Five'
    );
  });

  it('rejects a lone dot', () => {
    expect(numberToWords('.', { uppercase: false, useAnd: true })).toBe('');
  });
});

describe('number-to-words tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'number-to-words')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const shape = async () => (await config()).options.map((o) => [o.key, o.kind, o.default]);

  it('replaces the OmniTools menu entry', () => {
    expect(migratePath('/omni/number/number-to-words')).toBe('/number-to-words');
  });

  it('is a text tool with the original options and defaults', async () => {
    expect(await config()).toMatchObject({ template: 'texto', category: 'Maths' });
    expect(await shape()).toEqual([
      ['uppercase', 'toggle', false],
      ['useAnd', 'toggle', true],
    ]);
  });

  it('run accepts empty and blank text', async () => {
    const { run } = await config();
    for (const text of ['', '   ']) {
      expect(await run({ id: 'texto', text }, { uppercase: false, useAnd: true }, ctx)).toEqual({ id: 'texto', status: 'ok', text: '' });
    }
  });

  it('run writes in the language of the screen', async () => {
    const { run } = await config();
    const opts = { uppercase: false, useAnd: true };
    expect((await run({ id: 'texto', text: '7' }, opts, ctx)).text).toBe('Seven');
    locale.current = 'pt';
    expect((await run({ id: 'texto', text: '7' }, opts, ctx)).text).toBe('Sete');
    locale.current = 'en';
  });
});

describe('number-to-words texts', () => {
  const { t, setLocaleMessage } = createI18n({ legacy: false, locale: 'en' }).global;
  setLocaleMessage('en', en);
  setLocaleMessage('pt', pt);
  const text = (locale: string, key: string) => t(`tools.number-to-words.${key}`, 1, { locale });

  it('the numbers in the pt placeholder come out in correct Portuguese', () => {
    const examples = text('pt', 'input.placeholder').split('\n').map((line: string) => line.split(' ')[0]).join('\n');
    expect(numberToWords(examples, { uppercase: false, useAnd: true }, 'pt')).toBe(
      'Mil Duzentos E Trinta E Quatro\nTrês Vírgula Cinco'
    );
  });

  it('the input label says not to type thousands separators', () => {
    expect(text('pt', 'input.label')).toContain('1500, não 1.500');
    expect(text('en', 'input.label')).toContain('1500, not 1,500');
  });

  it('does not offer the result for cheques without checking it', () => {
    expect(text('pt', 'description')).not.toMatch(/cheque/i);
    expect(text('pt', 'description')).toContain('Confira');
    expect(text('en', 'description')).not.toMatch(/cheque/i);
    expect(text('en', 'description')).toContain('Check the result');
  });
});
