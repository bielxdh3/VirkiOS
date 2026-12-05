// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';

vi.mock('@vueuse/head', () => ({ useHead: () => {} }));
vi.mock('naive-ui', async (orig) => ({ ...(await orig<object>()), useThemeVars: () => ({ value: { textColor1: '#fff' } }) }));
vi.mock('../ui/c-link/c-link.theme', () => ({
  useTheme: () => ({ default: { textColor: '', hover: { textColor: '' }, outline: { color: '' } } }),
}));
vi.mock('vue-i18n', async (orig) => ({ ...(await orig<object>()), useI18n: () => ({ t: (_k: string, d: string) => d }) }));
vi.mock('@/components/FavoriteButton.vue', () => ({ default: { template: '<button data-test="fav" />' } }));

import ToolLayout from './tool.layout.vue';

describe('ToolLayout', () => {
  it('shows category, subcategory and favorite button in the header', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/json-prettify', component: { template: '<div />' }, meta: { name: 'JSON prettify', description: 'Formata JSON', category: 'JSON' } }, { path: '/:p(.*)*', component: { template: '<div />' } }],
    });
    await router.push('/json-prettify');
    const w = mount(ToolLayout, {
      global: {
        plugins: [router],
        stubs: { 'n-h1': { template: '<h1><slot /></h1>' }, 'n-tooltip': true },
        mocks: { $t: (k: string) => k },
      },
      slots: { default: '<p>corpo</p>' },
    });
    expect(w.text()).toContain('Dev e dados · JSON');
    expect(w.find('a[href="/c/dev"]').text()).toBe('Dev e dados');
    expect(w.find('a[href="/c/dev/json"]').text()).toBe('JSON');
    expect(w.find('[data-test="fav"]').exists()).toBe(true);
    expect(w.text()).toContain('Formata JSON');
  });
});
