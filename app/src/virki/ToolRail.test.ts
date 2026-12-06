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

import { createI18n } from 'vue-i18n';
import pt from '../../locales/pt.yml';

import ToolRail from './ToolRail.vue';
import css from './ToolRail.vue?raw';

async function render(props: { phone?: boolean } = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)*', component: { template: '<div />' }, meta: { isTool: true, category: 'JSON' } }],
  });
  await router.push('/json-prettify');
  const w = mount(ToolRail, { props, attachTo: document.body, global: { plugins: [router, createI18n({ legacy: false, locale: 'pt', messages: { pt } } as never)] } });
  return { w, router };
}


// Reads the declarations of one CSS rule from the component source (no regex, so it stays readable).
const rule = (css: string, selector: string, from = 0) => {
  const i = css.indexOf(`${selector} {`, from);
  return i < 0 ? '' : css.slice(i, css.indexOf('}', i));
};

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
    // overlay: the rail is fixed and the page column keeps its place (no layout push)
    expect(rule(css, '.vk-rail')).toContain('position: fixed');
    expect(rule(css, '.vk-rail.open')).toContain('width: 248px');
    expect(rule(css, '.rail-space')).toContain('width: 60px');
    w.unmount();
  });

  it('tells the toasts where the free space starts (rail closed, open, phone)', async () => {
    const root = document.documentElement.style;
    const { w } = await render();
    expect(root.getPropertyValue('--vk-toast-left')).toBe('76px');
    await w.get('[data-test="rail-toggle"]').trigger('click');
    expect(root.getPropertyValue('--vk-toast-left')).toBe('264px');
    await w.setProps({ phone: true });
    expect(root.getPropertyValue('--vk-toast-left')).toBe('16px');
    expect(root.getPropertyValue('--vk-toast-bottom')).toBe('68px');
    w.unmount();
    expect(root.getPropertyValue('--vk-toast-left')).toBe('');
  });

  it('moves focus into the overlay on open and back to the toggle on Esc', async () => {
    const { w } = await render();
    const toggle = w.get('[data-test="rail-toggle"]').element as HTMLElement;
    toggle.focus();
    await w.get('[data-test="rail-toggle"]').trigger('click');
    await new Promise((r) => setTimeout(r));
    expect(document.activeElement?.getAttribute('aria-current')).toBe('page');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise((r) => setTimeout(r));
    expect(document.activeElement).toBe(toggle);
    w.unmount();
  });

  it('labels icon-only items and keeps touch targets at 44px on phones', () => {
    expect(rule(css, '.phone .it')).toContain('height: 44px');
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
    expect(w.findAll('.it').every((i) => i.attributes('aria-label'))).toBe(true);
    w.unmount();
  });
});
