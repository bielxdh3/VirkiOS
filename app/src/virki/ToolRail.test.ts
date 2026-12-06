// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';

vi.mock('@/tools/tools.store', () => ({
  useToolStore: () => ({
    tools: [
      { name: 'Merge PDF', path: '/pdf-concat', category: 'PDF' },
      { name: 'Compress PDF', path: '/pdf-compressor', category: 'PDF' },
      { name: 'JSON prettify', path: '/json-prettify', category: 'JSON' },
    ],
  }),
}));

import ToolRail from './ToolRail.vue';

async function render(props: { phone?: boolean } = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)*', component: { template: '<div />' }, meta: { isTool: true, category: 'JSON' } }],
  });
  await router.push('/json-prettify');
  const w = mount(ToolRail, { props, attachTo: document.body, global: { plugins: [router] } });
  return { w, router };
}

describe('ToolRail', () => {
  it('is a collapsed rail that opens over the content (overlay) without pushing it', async () => {
    const { w } = await render();
    const nav = w.get('nav');
    expect(nav.classes()).not.toContain('open');
    expect(w.find('.rail-space').exists()).toBe(true);

    await w.get('[data-test="rail-toggle"]').trigger('click');
    expect(nav.classes()).toContain('open');
    expect(w.get('[data-test="rail-toggle"]').attributes('aria-expanded')).toBe('true');
    // the in-flow spacer stays 60px: the overlay floats above the page
    expect(w.find('.rail-space').exists()).toBe(true);
    w.unmount();
  });

  it('closes with Esc and when clicking outside', async () => {
    const { w } = await render();
    await w.get('[data-test="rail-toggle"]').trigger('click');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await w.vm.$nextTick();
    expect(w.get('nav').classes()).not.toContain('open');

    await w.get('[data-test="rail-toggle"]').trigger('click');
    await w.get('[data-test="rail-scrim"]').trigger('click');
    expect(w.get('nav').classes()).not.toContain('open');
    w.unmount();
  });

  it('closes when navigating', async () => {
    const { w, router } = await render();
    await w.get('[data-test="rail-toggle"]').trigger('click');
    await router.push('/c/pdf');
    await w.vm.$nextTick();
    expect(w.get('nav').classes()).not.toContain('open');
    w.unmount();
  });

  it('marks the current category and shows its subcategories when open', async () => {
    const { w } = await render();
    await w.get('[data-test="rail-toggle"]').trigger('click');
    expect(w.get('[aria-current="page"]').text()).toContain('Dev e dados');
    expect(w.text()).toContain('JSON');
    w.unmount();
  });

  it('asks to open the preferences from the foot of the rail', async () => {
    const { w } = await render();
    await w.get('[data-test="rail-prefs"]').trigger('click');
    expect(w.emitted('prefs')).toHaveLength(1);
    w.unmount();
  });

  it('on phones becomes a bottom bar with Início, Buscar, the category and Preferências', async () => {
    const { w } = await render({ phone: true });
    expect(w.get('nav').classes()).toContain('phone');
    expect(w.find('.rail-space').exists()).toBe(false);
    expect(w.find('[data-test="rail-toggle"]').exists()).toBe(false);
    const items = w.findAll('.it').map((i) => i.text());
    expect(items).toEqual(['Início', 'Buscar ferramenta', 'Dev e dados', 'Preferências']);
    w.unmount();
  });
});
