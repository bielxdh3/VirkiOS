// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetToasts, useToasts } from '../../kit/toasts';
import WhyBox from './WhyBox.vue';
import { i18nPlugin, setup } from './test-utils';

const mountIt = (props: Record<string, unknown> = {}) =>
  mount(WhyBox, { props: { what: 'quebrou', todo: 'baixe de novo', details: 'xref not found', ...props }, attachTo: document.body, global: { plugins: [i18nPlugin()] } });

beforeEach(() => {
  setup();
  resetToasts();
  vi.useRealTimers();
});

describe('WhyBox', () => {
  it('shows what happened and what to do, with the given role', () => {
    const w = mountIt({ role: 'alert' });
    expect(w.text()).toContain('O que aconteceu: quebrou');
    expect(w.text()).toContain('O que fazer: baixe de novo');
    expect(w.get('.vk-why').attributes('role')).toBe('alert');
    w.unmount();
  });

  it('copies the details and says "Copiado" in a live region', async () => {
    const writeText = vi.fn<(t: string) => Promise<void>>(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const w = mountIt();
    await w.get('[data-test="copy-details"]').trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith('xref not found');
    expect(w.get('[data-test="copy-details"]').text()).toBe('Copiado');
    expect(w.get('[aria-live="polite"]').text()).toContain('Copiado');
    w.unmount();
    vi.unstubAllGlobals();
  });

  it('without clipboard access it shows the text in a notice so it can be copied by hand', async () => {
    vi.stubGlobal('navigator', {});
    const w = mountIt();
    await w.get('[data-test="copy-details"]').trigger('click');
    await flushPromises();
    expect(useToasts().toasts.value[0].label).toContain('xref not found');
    expect(w.get('[data-test="copy-details"]').text()).toBe('Copiar detalhes técnicos');
    w.unmount();
    vi.unstubAllGlobals();
  });
});
