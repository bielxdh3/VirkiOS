// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createI18n } from 'vue-i18n';
import pt from '../../locales/pt.yml';

vi.mock('@/tools/tools.store', () => ({
  useToolStore: () => ({
    tools: [
      { name: 'Merge PDF', path: '/pdf/merge-pdf', category: 'PDF' },
      { name: 'Encrypt PDF', path: '/pdf/encrypt-pdf', category: 'PDF' },
      { name: 'JSON prettify', path: '/json-prettify', category: 'JSON' },
    ],
  }),
}));

import CategoryPage from './CategoryPage.vue';

describe('CategoryPage', () => {
  it('lists only the tools of the subcategory', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/c/:category/:sub?', component: CategoryPage }, { path: '/:p(.*)*', component: { template: '<div />' } }] });
    await router.push('/c/pdf/organizar');
    const w = mount(CategoryPage, { global: { plugins: [router, createI18n({ legacy: false, locale: 'pt', messages: { pt } } as never)] } });
    expect(w.text()).toContain('Merge PDF');
    expect(w.text()).not.toContain('Encrypt PDF');
    expect(w.text()).not.toContain('JSON prettify');
  });
});

describe('CategoryPage unknown', () => {
  it('shows not-found message with link home', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/c/:category/:sub?', component: CategoryPage }, { path: '/:p(.*)*', component: { template: '<div />' } }] });
    await router.push('/c/nope');
    const w = mount(CategoryPage, { global: { plugins: [router, createI18n({ legacy: false, locale: 'pt', messages: { pt } } as never)] } });
    expect(w.text()).toContain('Categoria não encontrada');
    expect(w.find('a[href="/"]').exists()).toBe(true);
  });
});
