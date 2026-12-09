// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import en from '../../locales/en.yml';
import pt from '../../locales/pt.yml';
import { CATEGORIES, SUBCATEGORY_NAMES, slugify } from './taxonomy';
import ToolRow from './ToolRow.vue';

const i18nFor = (locale: 'en' | 'pt') => createI18n({ legacy: false, locale, messages: { en, pt } } as never);

describe('taxonomy labels follow the active locale', () => {
  const tool = { name: 'Audio converter', path: '/audio-converter', category: 'Audio' };

  it('shows English category and subcategory labels', () => {
    const w = mount(ToolRow, { props: { tool }, global: { plugins: [i18nFor('en')] } });
    expect(w.find('.meta').text()).toBe('Video and audio · Audio');
  });

  it('keeps Portuguese labels in pt', () => {
    const w = mount(ToolRow, { props: { tool }, global: { plugins: [i18nFor('pt')] } });
    expect(w.find('.meta').text()).toBe('Vídeo e áudio · Áudio');
  });

  it('has a label key for every category and every subcategory in both locales', () => {
    expect(SUBCATEGORY_NAMES.length).toBeGreaterThan(30);
    for (const [locale, lang] of [['en', en], ['pt', pt]] as Array<[string, Record<string, any>]>) {
      for (const c of CATEGORIES) {
        expect(lang.taxonomy.category[c.id], `${locale} category ${c.id}`).toBeTruthy();
      }
      for (const sub of SUBCATEGORY_NAMES) {
        expect(lang.taxonomy.sub[slugify(sub)], `${locale} subcategory ${sub}`).toBeTruthy();
      }
    }
  });
});
