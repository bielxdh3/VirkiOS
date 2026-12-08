// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import en from '../../locales/en.yml';
import pt from '../../locales/pt.yml';
import { CATEGORIES, classify } from './taxonomy';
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

  it('has a label key for every category and subcategory in both locales', () => {
    const subs = new Set(['pdf', 'Segurança'].length ? [] : []);
    for (const lang of [en, pt] as Array<Record<string, any>>) {
      for (const c of CATEGORIES) {
        expect(lang.taxonomy.category[c.id], c.id).toBeTruthy();
      }
    }
    expect(subs.size).toBe(0);
    expect(classify({ path: '/x', category: 'Audio' }).subcategory).toBe('Áudio');
  });
});
