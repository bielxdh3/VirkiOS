// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { defineComponent } from 'vue';
import ToolPanel from './ToolPanel.vue';
import { i18nPlugin, setup } from './test-utils';

vi.mock('@/components/FavoriteButton.vue', () => ({ default: { template: '<button data-test="fav" />' } }));

const Icon = defineComponent({ render: () => null });

beforeEach(() => {
  setup();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe('ToolPanel', () => {
  it('draws the one header of a tool (icon, h1, description, privacy) and the panel', () => {
    const w = mount(ToolPanel, { props: { title: 'Título', description: 'Descrição', icon: Icon }, slots: { default: '<p class="x">corpo</p>' }, global: { plugins: [i18nPlugin()] } });
    expect(w.findAll('h1')).toHaveLength(1);
    expect(w.text()).toContain('Descrição');
    expect(w.text()).toContain('Processado no seu aparelho');
    expect(w.find('.vk-nod').exists()).toBe(true);
  });

  it('plays the entrance: blocks get an order and, with no frames at all, the final class comes by timer', () => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const w = mount(ToolPanel, { props: { title: 'T', description: 'D' }, slots: { default: '<p>a</p><p>b</p>' }, global: { plugins: [i18nPlugin()] } });
    const root = w.get('.vk-tool');
    expect(root.classes()).toContain('vk-go-soft');
    expect(w.findAll('.vk-a').length).toBeGreaterThanOrEqual(4);
    vi.advanceTimersByTime(2100);
    expect(root.classes()).toContain('vk-go-done');
    vi.unstubAllGlobals();
  });

  it('shows the favourite button only on a real tool route (the layout no longer draws it for Virki tools)', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/t', component: { template: '<div />' }, meta: { isTool: true, name: 'T' } }] });
    await router.push('/t');
    const inTool = mount(ToolPanel, { props: { title: 'T', description: 'D' }, global: { plugins: [i18nPlugin(), router] } });
    expect(inTool.find('[data-test="fav"]').exists()).toBe(true);
    const loose = mount(ToolPanel, { props: { title: 'T', description: 'D' }, global: { plugins: [i18nPlugin()] } });
    expect(loose.find('[data-test="fav"]').exists()).toBe(false);
  });
});
