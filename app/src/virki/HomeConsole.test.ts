// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { computed, reactive } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createI18n } from 'vue-i18n';
import pt from '../../locales/pt.yml';

const tools = [
  { name: 'Merge PDF', path: '/pdf/merge-pdf', category: 'PDF', description: 'Juntar PDFs' },
  { name: 'JSON prettify', path: '/json-prettify', category: 'JSON', description: 'Formatar json' },
];
const recent = { value: [] as typeof tools };
const favorites = { value: [] as typeof tools };

vi.mock('@/tools/tools.store', () => ({ useToolStore: () => ({ tools, favoriteTools: favorites.value }) }));
vi.mock('@/external-tools', () => ({ showcaseApps: [{ name: 'CyberChef', description: 'Receitas de dados', url: '/cyberchef/' }] }));
vi.mock('./recent.store', () => ({ useRecentTools: () => reactive({ recentTools: computed(() => recent.value) }) }));

import HomeConsole from './HomeConsole.vue';

async function render() {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }] });
  await router.push('/');
  const push = vi.spyOn(router, 'push');
  const w = mount(HomeConsole, { global: { plugins: [router, createI18n({ legacy: false, locale: 'pt', messages: { pt } } as never)] }, attachTo: document.body });
  return { w, push };
}

describe('HomeConsole', () => {
  beforeEach(() => {
    recent.value = [];
  });

  it('searches and opens the first result on Enter', async () => {
    const { w, push } = await render();
    expect(w.text()).toContain('O que você quer fazer hoje?');
    await w.find('input').setValue('json');
    await vi.waitFor(() => expect(w.text()).toContain('JSON prettify'));
    expect(w.text()).toContain('Dev e dados');
    await w.find('input').trigger('keydown', { key: 'Enter' });
    expect(push).toHaveBeenCalledWith('/json-prettify');
  });

  it('groups recents by category', async () => {
    recent.value = [tools[0], tools[1]];
    const { w } = await render();
    await flushPromises();
    expect(w.text()).toContain('PDF');
    expect(w.text()).toContain('Dev e dados');
    expect(w.text()).not.toContain('Comece pela busca acima');
  });

  it('shows empty hint without recents', async () => {
    const { w } = await render();
    expect(w.text()).toContain('Comece pela busca acima');
  });

  it('"/" focuses the field and lists categories; Enter opens /c/<id>', async () => {
    const { w, push } = await render();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    await flushPromises();
    expect(document.activeElement).toBe(w.find('input').element);
    expect((w.find('input').element as HTMLInputElement).value).toBe('');
    expect(w.text()).toContain('Vídeo e áudio');
    await w.find('input').trigger('keydown', { key: 'ArrowDown' });
    await w.find('input').trigger('keydown', { key: 'Enter' });
    expect(push).toHaveBeenCalledWith('/c/midia');
  });

  it('lists whole apps under "Outras ferramentas legais" as plain links', async () => {
    const { w } = await render();
    expect(w.text()).toContain('Outras ferramentas legais');
    const link = w.find('a.showcase-card');
    expect(link.attributes('href')).toBe('/cyberchef/');
    expect(link.text()).toContain('CyberChef');
  });
});
