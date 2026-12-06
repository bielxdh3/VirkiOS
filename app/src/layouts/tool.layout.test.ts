// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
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

async function render(meta: Record<string, unknown> = {}, path = '/json-prettify') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/c/:category', component: { template: '<div />' } },
      { path, component: { template: '<div />' }, meta: { name: 'JSON prettify', description: 'Formata JSON', category: 'JSON', ...meta } },
    ],
  });
  await router.push(path);
  const w = mount(ToolLayout, {
    global: {
      plugins: [router],
      stubs: { 'n-h1': { template: '<h1><slot /></h1>' }, 'n-tooltip': true, NavbarButtons: true, 'command-palette': true, DownloadButton: true },
      mocks: { $t: (k: string) => k },
    },
    slots: { default: '<p>corpo</p>' },
  });
  return { w, router };
}

afterEach(() => window.history.replaceState(null, ''));

describe('ToolLayout', () => {
  it('shows Voltar, the category / tool path, header and favorite button', async () => {
    const { w } = await render();
    expect(w.get('[data-test="back"]').text()).toContain('Voltar');
    const crumb = w.get('[data-test="crumb"]');
    expect(crumb.text()).toBe('Dev e dados / JSON prettify');
    expect(crumb.get('a').attributes('href')).toBe('/c/dev');
    expect(w.find('[data-test="fav"]').exists()).toBe(true);
    expect(w.text()).toContain('Formata JSON');
    expect(w.text()).toContain('corpo');
  });

  it('Voltar goes to the category page when there is no history', async () => {
    const { w, router } = await render();
    await w.get('[data-test="back"]').trigger('click');
    await new Promise((r) => setTimeout(r));
    expect(router.currentRoute.value.path).toBe('/c/dev');
  });

  it('Voltar uses router.back() when there is history', async () => {
    const { w, router } = await render();
    window.history.replaceState({ back: '/anterior' }, '');
    const back = vi.spyOn(router, 'back').mockImplementation(() => {});
    await w.get('[data-test="back"]').trigger('click');
    expect(back).toHaveBeenCalledOnce();
  });

  it('offers both code buttons for an inherited tool, at the end of the page', async () => {
    const { w } = await render();
    const links = w.get('.vk-code-links');
    expect(links.get('[data-test="code-original"]').attributes('href')).toContain('sharevb/it-tools');
    expect(links.get('[data-test="code-virki"]').attributes('href')).toContain('bielxdh3/VirkiOS');
    // direct child of the page column (outside the centered content) so margin-top:auto pushes it down
    expect(links.element.parentElement?.classList.contains('vk-tool-page')).toBe(true);
  });

  it('only shows the Virki button for tools created in Virki', async () => {
    const { w } = await render({ source: { original: null } });
    expect(w.find('[data-test="code-original"]').exists()).toBe(false);
    expect(w.find('[data-test="code-virki"]').exists()).toBe(true);
  });
});
