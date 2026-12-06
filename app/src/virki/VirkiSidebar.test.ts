// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createPinia, setActivePinia } from 'pinia';
import { useStyleStore } from '@/stores/style.store';

vi.mock('@/tools/tools.store', () => ({
  useToolStore: () => ({
    tools: [
      { name: 'Merge PDF', path: '/pdf/merge-pdf', category: 'PDF' },
      { name: 'Encrypt PDF', path: '/pdf/encrypt-pdf', category: 'PDF' },
      { name: 'JSON prettify', path: '/json-prettify', category: 'JSON' },
      { name: 'Hash', path: '/hash', category: 'Cripto', rawCategory: 'Crypto' },
    ],
  }),
}));

import { createI18n } from 'vue-i18n';
import pt from '../../locales/pt.yml';

import VirkiSidebar from './VirkiSidebar.vue';

async function render(path: string, meta?: Record<string, unknown>) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/c/:category/:sub?', component: { template: '<div />' } },
      { path: '/json-prettify', component: { template: '<div />' }, meta },
      { path: '/:pathMatch(.*)*', component: { template: '<div />' } },
    ],
  });
  await router.push(path);
  setActivePinia(createPinia());
  return mount(VirkiSidebar, { global: { plugins: [router, createI18n({ legacy: false, locale: 'pt', messages: { pt } } as never)] } });
}

describe('VirkiSidebar', () => {
  it('shows categories with counts and hides empty ones', async () => {
    const w = await render('/');
    const text = w.text();
    expect(text).toMatch(/Tudo\s*4/);
    expect(text).toMatch(/PDF\s*2/);
    expect(text).toMatch(/Dev e dados\s*1/);
    expect(text).toMatch(/Cripto\s*1/);
    expect(text).not.toContain('Segurança');
  });

  it('shows subcategories of the active category', async () => {
    const w = await render('/c/pdf');
    const text = w.text();
    expect(text).toMatch(/Segurança\s*1/);
    expect(text).toMatch(/Organizar\s*1/);
    expect(w.find('a[href="/c/pdf/seguranca"]').exists()).toBe(true);
  });

  it('marks active links with aria-current', async () => {
    const w = await render('/c/pdf/organizar');
    expect(w.find('a[href="/c/pdf/organizar"]').attributes('aria-current')).toBe('page');
    expect(w.find('a[href="/c/pdf"]').attributes('aria-current')).toBeUndefined();
  });

  it('has footer and logo', async () => {
    const w = await render('/');
    expect(w.text()).toContain('Tudo roda no seu navegador');
    expect(w.find('[aria-label="Virki OS"]').exists()).toBe(true);
  });

  it('opens the preferences drawer from the foot of the sidebar', async () => {
    const w = await render('/');
    await w.get('[data-test="sidebar-prefs"]').trigger('click');
    expect(useStyleStore().isPrefsOpen).toBe(true);
  });
});
