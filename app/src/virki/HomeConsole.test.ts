// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { computed, reactive, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createI18n } from 'vue-i18n';
import pt from '../../locales/pt.yml';
import en from '../../locales/en.yml';

const tools = [
  { name: 'PDF merge', path: '/pdf-merge', category: 'PDF', description: 'Combine PDF documents', keywords: ['pdf', 'merge', 'join'] },
  { name: 'JSON prettify', path: '/json-prettify', category: 'JSON', description: 'Format JSON', keywords: ['json', 'format'] },
  { name: 'Image compression', path: '/image-compress', category: 'Images', description: 'Reduce image file size', keywords: ['image', 'photo', 'compress', 'reduce'] },
  { name: 'E-book conversion', path: '/ebook-converter', category: 'Converters', description: 'Convert ebooks', keywords: ['ebook', 'calibre'], requiresLogin: true },
];
const recent = { value: [] as typeof tools };
const favorites = { value: [] as typeof tools };

vi.mock('@/tools/tools.store', () => ({ useToolStore: () => ({ tools, favoriteTools: favorites.value }) }));
vi.mock('@/external-tools', () => ({ showcaseApps: [{ name: 'CyberChef', description: 'Receitas de dados', url: '/cyberchef/' }] }));
vi.mock('./recent.store', () => ({ useRecentTools: () => reactive({
  recentTools: computed(() => recent.value),
  clearRecent: () => { recent.value = []; },
}) }));
vi.mock('@/virki/auth/session', () => ({ useVirkiSession: () => ({ state: ref('anonymous'), refresh: vi.fn<() => Promise<void>>().mockResolvedValue(undefined) }) }));

import HomeConsole from './HomeConsole.vue';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs') as typeof import('node:fs');
const { resolve } = globalThis.process.getBuiltinModule('node:path') as typeof import('node:path');

async function render(locale = 'pt') {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }] });
  await router.push('/');
  const push = vi.spyOn(router, 'push');
  const w = mount(HomeConsole, { global: { plugins: [router, createI18n({ legacy: false, locale, messages: { pt, en } } as never)] }, attachTo: document.body });
  return { w, push };
}

describe('HomeConsole', () => {
  beforeEach(() => {
    recent.value = [];
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('searches and opens the first result on Enter', async () => {
    const { w, push } = await render();
    expect(w.text()).toContain('O que você precisa?');
    await w.find('input').setValue('json');
    await vi.waitFor(() => expect(w.text()).toContain('JSON prettify'));
    expect(w.text()).toContain('Dev e dados');
    await w.find('input').trigger('keydown', { key: 'Enter' });
    expect(push).toHaveBeenCalledWith('/json-prettify');
  });

  it('finds a tool from Portuguese intent while the interface is in English', async () => {
    const { w, push } = await render('en');
    await w.find('input').setValue('juntar pdf');
    await vi.waitFor(() => expect(w.text()).toContain('PDF merge'));
    await w.find('input').trigger('keydown', { key: 'Enter' });
    expect(push).toHaveBeenCalledWith('/pdf-merge');
  });

  it('matches accentless and misspelled intent phrases', async () => {
    const { w } = await render('en');
    await w.find('input').setValue('deixar foto menor');
    await vi.waitFor(() => expect(w.text()).toContain('Image compression'));
    await w.find('input').setValue('mreg pdf');
    await vi.waitFor(() => expect(w.text()).toContain('PDF merge'));
  });

  it('suggests useful search phrases when there are no matches', async () => {
    const { w } = await render('en');
    await w.find('input').setValue('imaginarytask');
    await vi.waitFor(() => expect(w.text()).toContain('No tools matched that search.'));
    expect(w.text()).toContain('Describe the task');
  });

  it('offers a random tool, skips login-gated tools for an anonymous visitor, and avoids repeats until exhausted', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const { w, push } = await render();
    const button = w.find('[data-test="random-tool"]');
    try {
      expect(button.exists()).toBe(true);
      if (!button.exists()) {
        return;
      }
      await button.trigger('click');
      await button.trigger('click');
      await button.trigger('click');
      await button.trigger('click');
      expect(push.mock.calls.map(([path]) => path)).toEqual(['/pdf-merge', '/json-prettify', '/image-compress', '/pdf-merge']);
    }
    finally {
      random.mockRestore();
    }
  });

  it('makes a search result that is fading out inert, so it cannot be clicked or focused', async () => {
    const { w } = await render('en');
    // Real TransitionGroup with frames frozen: the leaving link stays in the DOM for the assertion.
    w.unmount();
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }] });
    const live = mount(HomeConsole, {
      global: { plugins: [router, createI18n({ legacy: false, locale: 'en', messages: { pt, en } } as never)], stubs: { 'transition-group': false } },
      attachTo: document.body,
    });
    await live.find('input').setValue('json');
    await vi.waitFor(() => expect(live.find('#home-search-results').text()).toContain('JSON prettify'));
    await live.find('input').setValue('pdf');
    await vi.waitFor(() => expect(live.find('#home-search-results').text()).toContain('PDF merge'));

    const links = live.findAll('.result-link');
    const leaving = links.filter(link => link.text().includes('JSON prettify'));
    expect(leaving).toHaveLength(1);
    expect(leaving[0].element.hasAttribute('inert')).toBe(true);
    expect(links.find(link => link.text().includes('PDF merge'))?.element.hasAttribute('inert')).toBe(false);
    live.unmount();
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

  it('shows recently used and most used sections with a clear-recents action', async () => {
    recent.value = [tools[0]];
    const { w } = await render('en');
    await flushPromises();
    expect(w.text()).toContain('Recently used');
    expect(w.text()).toContain('Most used by people');
    expect(w.find('[data-test="clear-recents"]').exists()).toBe(true);
    expect(w.text()).toContain('PDF merge');
    await w.find('[data-test="clear-recents"]').trigger('click');
    expect(recent.value).toEqual([]);
  });

  it('renders the most-used tools returned by the stats API', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      json: async () => ({ tools: [{ toolId: '/image-compress', opens: 18 }] }),
    } as Response);
    vi.stubGlobal('fetch', fetcher);
    const { w } = await render('en');

    await vi.waitFor(() => expect(w.find('[data-test="most-used"]').text()).toContain('Image compression'));
    expect(fetcher).toHaveBeenCalledWith('/api/v1/stats/top?limit=8', expect.objectContaining({
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    }));
  });

  it('allows long home-card titles to wrap inside narrow card tracks', () => {
    const source = readFileSync(resolve(globalThis.process.cwd(), 'src/virki/HomeConsole.vue'), 'utf8');
    const cardNameRule = source.match(/\.card-name\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(cardNameRule).toMatch(/overflow-wrap\s*:\s*anywhere\s*;/);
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
