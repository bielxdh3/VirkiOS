// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: exampleCards of src/pages/tools/time/check-leap-years/index.tsx
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { migratePath } from '@/virki/omni/migrated';
import { checkLeapYear } from './service';

describe('checkLeapYear', () => {
  it('tells which years from 2025 to 2040 are leap years', () => {
    const years = Array.from({ length: 16 }, (_, i) => 2025 + i);
    const expected = years.map((year) => `${year} ${[2028, 2032, 2036, 2040].includes(year) ? 'is a leap year.' : 'is not a leap year.'}`);
    expect(checkLeapYear(years.join('\n'))).toBe(expected.join('\n'));
  });

  it('follows the century rule and flags what is not a year', () => {
    expect(checkLeapYear('1900\n\n2000\nabc')).toBe('1900 is not a leap year.\n2000 is a leap year.\nabc: Invalid year');
  });
});

describe('check-leap-years tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'check-leap-years')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };

  it('replaces the OmniTools menu entry', () => {
    expect(migratePath('/omni/time/check-leap-years')).toBe('/check-leap-years');
  });

  it('is a text tool without options', async () => {
    expect(await config()).toMatchObject({ template: 'texto', category: 'Datetime', options: [] });
  });

  it('run checks the typed years', async () => {
    const { run } = await config();
    expect(await run({ id: 'texto', text: '2028' }, {}, ctx)).toEqual({ id: 'texto', status: 'ok', text: '2028 is a leap year.' });
  });

  it('run gives an empty result for empty and blank text', async () => {
    const { run } = await config();
    for (const text of ['', '   ']) {
      expect(await run({ id: 'texto', text }, {}, ctx)).toEqual({ id: 'texto', status: 'ok', text: '' });
    }
  });
});
