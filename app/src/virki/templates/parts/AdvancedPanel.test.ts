// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { usePrefsStore } from '../../kit/prefs.store';
import AdvancedPanel from './AdvancedPanel.vue';
import { i18nPlugin, setup } from './test-utils';

const Icon = defineComponent({ render: () => null });
const groups = [
  { group: 'imagens', icon: Icon, options: [{ kind: 'toggle', key: 'cinza' } as const, { kind: 'range', key: 'qualidade', min: 10, max: 100 } as const] },
  { group: 'fontes', icon: Icon, options: [{ kind: 'toggle', key: 'embutir' } as const] },
];

const mountIt = () =>
  mount(AdvancedPanel, { props: { toolId: 'vk-demo', groups, modelValue: { qualidade: 75 } }, attachTo: document.body, global: { plugins: [i18nPlugin()] } });

beforeEach(() => {
  setup();
  vi.useFakeTimers();
  vi.stubGlobal('scrollTo', vi.fn<() => void>());
  window.scrollTo = vi.fn<() => void>() as never;
});

describe('AdvancedPanel', () => {
  it('starts closed: aria-expanded false, content inert, and the real count of settings', () => {
    const w = mountIt();
    const head = w.get('.vk-adv-head');
    expect(head.attributes('aria-expanded')).toBe('false');
    expect(head.text()).toContain('3 ajustes');
    const region = w.get('[role="region"]');
    expect(region.attributes('inert')).toBeDefined();
    expect(head.attributes('aria-controls')).toBe(region.attributes('id'));
    w.unmount();
  });

  it('opens on click: aria-expanded true and no longer inert; closing makes it inert again', async () => {
    const w = mountIt();
    await w.get('.vk-adv-head').trigger('click');
    expect(w.get('.vk-adv-head').attributes('aria-expanded')).toBe('true');
    expect(w.get('[role="region"]').attributes('inert')).toBeUndefined();
    await w.get('.vk-adv-head').trigger('click');
    expect(w.get('[role="region"]').attributes('inert')).toBeDefined();
    w.unmount();
  });

  it('scrolls to the options only when the preference is "rolar"', async () => {
    const prefs = usePrefsStore();
    const w = mountIt();
    prefs.advanced = 'ficar';
    await w.get('.vk-adv-head').trigger('click');
    vi.advanceTimersByTime(700);
    expect(window.scrollTo).not.toHaveBeenCalled();
    await w.get('.vk-adv-head').trigger('click');
    prefs.advanced = 'rolar';
    await w.get('.vk-adv-head').trigger('click');
    vi.advanceTimersByTime(700);
    expect(window.scrollTo).toHaveBeenCalled();
    w.unmount();
  });

  it('uses the equal-height card grid', () => {
    const w = mountIt();
    expect(w.findAll('.vk-adv-group')).toHaveLength(2);
    w.unmount();
  });
});
