// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import baseLayout from '../../layouts/base.layout.vue?raw';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import SiteFooter from './SiteFooter.vue';

function render(locale: 'pt' | 'en') {
  const i18n = createI18n({ legacy: false, locale, messages: { pt: pt as never, en: en as never } });
  return mount(SiteFooter, { global: { plugins: [i18n] } });
}

describe('site footer', () => {
  it.each(['pt', 'en'] as const)('shows the source notice, the licenses link and the credits in %s', (locale) => {
    const wrapper = render(locale);
    const source = wrapper.get('[data-test="source-link"]');
    expect(source.attributes('href')).toBe('https://github.com/bielxdh3/VirkiOS');
    expect(wrapper.get('[data-test="licenses-link"]').attributes('href')).toContain('/docs/licencas-terceiros.md');
    expect(wrapper.get('[data-test="agpl-notice"]').text()).toMatch(/AGPL/);
    const credits = wrapper.get('[data-test="credits"]').text();
    for (const name of ['it-tools', 'CyberChef', 'BentoPDF', 'OmniTools', 'whisper.cpp', 'MyIP']) {
      expect(credits).toContain(name);
    }
    expect(wrapper.text()).not.toContain('siteFooter.');
  });

  it('is written in each language', () => {
    expect(render('pt').text()).toMatch(/código-fonte/i);
    expect(render('en').text()).toMatch(/source code/i);
  });

  it('opens every link safely in a new tab', () => {
    const links = render('en').findAll('a');
    expect(links.length).toBeGreaterThanOrEqual(8);
    for (const link of links) {
      expect(link.attributes('target')).toBe('_blank');
      expect(link.attributes('rel')).toContain('noopener');
    }
  });

  it('keeps each credit name and license inside one wrapping item', () => {
    const wrapper = render('pt');
    const items = wrapper.findAll('[data-test="credit-item"]');

    expect(items).toHaveLength(6);
    for (const item of items) {
      const link = item.find('a');
      expect(link.exists()).toBe(true);
      expect(link.classes()).toContain('credit-link');
      expect(item.find('.lic').exists()).toBe(true);
    }
    expect(wrapper.get('[data-test="licenses-link"]').text()).toBe('Licenças e créditos');
  });

  it('is rendered on every page layout except the standalone download', () => {
    expect(baseLayout.match(/<SiteFooter\s*\/>/g)?.length).toBe(2);
    expect(baseLayout).toContain("import SiteFooter from '@/virki/kit/SiteFooter.vue'");
  });
});
