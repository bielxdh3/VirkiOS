import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import '../audio-speed';
import '../audio-trim';

describe.each(['pt', 'en'] as const)('the input errors of the audio tools (%s)', (locale) => {
  const { t, te } = createI18n({ legacy: false, locale, messages: { pt, en } } as never).global as unknown as { t: (key: string) => string; te: (key: string) => boolean };

  it.each([['audio-speed', 'invalid-speed'], ['audio-trim', 'invalid-time']])('%s explains %s', (id, code) => {
    expect(vkToolConfigs().find((c) => c.id === id)!.errors).toContain(code);
    for (const part of ['what', 'todo']) {
      const key = `tools.${id}.errors.${code}.${part}`;
      expect(te(key)).toBe(true);
      expect(t(key)).not.toBe('');
    }
  });
});
