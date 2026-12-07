// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: exampleCards of src/pages/tools/time/discord-timestamp/index.tsx
import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { migratePath } from '@/virki/omni/migrated';
import { DiscordTimestampGenerator } from './service';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';

describe('DiscordTimestampGenerator', () => {
  it('converts a single datetime', () => {
    expect(DiscordTimestampGenerator('2025-03-15T10:00:00', { format: 'F', enforceUTC: true })).toBe('<t:1742032800:F>');
  });

  it('converts multiple datetimes, keeping blank lines', () => {
    const input = '2025-03-15T10:00:00\n2025-07-20T18:45:00\n\n2025-11-05T08:15:00';
    expect(DiscordTimestampGenerator(input, { format: 'f', enforceUTC: true }))
      .toBe('<t:1742032800:f>\n<t:1753037100:f>\n\n<t:1762330500:f>');
  });

  it('marks a line that is not a date', () => {
    expect(DiscordTimestampGenerator('amanhã', { format: 'R', enforceUTC: true })).toBe('❌  amanhã');
  });

  it('reads the time as local when UTC is off', () => {
    const local = Math.floor(new Date('2025-03-15T10:00:00').getTime() / 1000);
    expect(DiscordTimestampGenerator('2025-03-15T10:00:00', { format: 't', enforceUTC: false })).toBe(`<t:${local}:t>`);
  });
});

describe('discord-timestamp tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'discord-timestamp')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const shape = async () => (await config()).options.map((o) => [o.key, o.kind, o.default]);

  it('replaces the OmniTools menu entry', () => {
    expect(migratePath('/omni/time/discord-timestamp')).toBe('/discord-timestamp');
  });

  it('is a text tool with the original options, in the order of the original screen', async () => {
    expect(await config()).toMatchObject({ template: 'texto', category: 'Datetime' });
    expect(await shape()).toEqual([
      ['enforceUTC', 'toggle', true],
      ['format', 'select', 'F'],
    ]);
    expect((await config()).options[1]).toMatchObject({ values: ['t', 'T', 'd', 'D', 'f', 'F', 'R'] });
  });

  it('run converts following the options', async () => {
    const { run } = await config();
    expect(await run({ id: 'texto', text: '2025-03-15T10:00:00' }, { format: 'R', enforceUTC: true }, ctx))
      .toEqual({ id: 'texto', status: 'ok', text: '<t:1742032800:R>' });
  });

  it('run gives an empty result for empty and blank text', async () => {
    const { run } = await config();
    for (const text of ['', '   ']) {
      expect(await run({ id: 'texto', text }, { format: 'F', enforceUTC: true }, ctx)).toEqual({ id: 'texto', status: 'ok', text: '' });
    }
  });
});

describe('discord-timestamp input label', () => {
  it.each(['pt', 'en'])('%s: shows the only date format that works', (locale) => {
    const { t, setLocaleMessage } = createI18n({ legacy: false, locale: 'en' }).global;
    setLocaleMessage('en', en);
    setLocaleMessage('pt', pt);
    const label = t('tools.discord-timestamp.input.label', 1, { locale });
    expect(label).toContain('2025-03-15T10:00');
    expect(DiscordTimestampGenerator('2025-03-15T10:00', { format: 'F', enforceUTC: true })).toBe('<t:1742032800:F>');
  });
});
