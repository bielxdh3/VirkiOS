// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createI18n } from 'vue-i18n';
import { defineComponent, ref } from 'vue';
import pt from '../../../locales/pt.yml';

vi.mock('./fonts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./fonts')>()),
  loadFont: vi.fn<(id: string) => Promise<void>>(async () => {}),
}));

import { loadFont } from './fonts';
import PrefsDrawer from './PrefsDrawer.vue';
import { usePrefsStore } from './prefs.store';

const Host = defineComponent({
  components: { PrefsDrawer },
  setup() {
    const show = ref(false);
    return { show };
  },
  template: '<button id="opener" @click="show = true">abrir</button><PrefsDrawer v-model:show="show" />',
});

const mountHost = () => {
  const i18n = createI18n({ legacy: false, locale: 'pt', messages: { pt } } as never);
  return mount(Host, { attachTo: document.body, global: { plugins: [i18n] } });
};

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('style');
  document.documentElement.className = '';
  document.body.innerHTML = '';
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  setActivePinia(createPinia());
});

describe('PrefsDrawer', () => {
  it('closes with Esc and gives focus back to the opener', async () => {
    const w = mountHost();
    const opener = w.get('#opener').element as HTMLButtonElement;
    opener.focus();
    await w.get('#opener').trigger('click');
    await flushPromises();
    expect(document.body.textContent).toContain('Tamanho do texto');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    await flushPromises();
    expect((w.vm as unknown as { show: boolean }).show).toBe(false);
    expect(document.activeElement).toBe(opener);
    w.unmount();
  });

  it('changing "Tamanho do texto" updates --vk-fs', async () => {
    const w = mountHost();
    await w.get('#opener').trigger('click');
    await flushPromises();
    const grande = [...document.querySelectorAll<HTMLElement>('[role="radio"], label, button')].find(
      (el) => el.textContent?.trim() === 'Grande',
    );
    expect(grande).toBeTruthy();
    grande?.click();
    await flushPromises();
    expect(usePrefsStore().textSize).toBe('grande');
    expect(document.documentElement.style.getPropertyValue('--vk-fs')).toBe('15.5px');
    w.unmount();
  });

  it('shows all 25 fonts in their own typeface and loads them when the list opens', async () => {
    const w = mountHost();
    await w.get('#opener').trigger('click');
    await flushPromises();
    const options = document.querySelectorAll<HTMLElement>('[role="option"]');
    expect(options).toHaveLength(25);
    expect(options[0].style.fontFamily).toContain('Sora');
    expect(vi.mocked(loadFont).mock.calls.length).toBeGreaterThanOrEqual(24);
    w.unmount();
  });

  it('choosing a font and restoring the default', async () => {
    const w = mountHost();
    await w.get('#opener').trigger('click');
    await flushPromises();
    const lora = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes('Lora'));
    lora?.click();
    expect(usePrefsStore().font).toBe('lora');
    const reset = [...document.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent?.includes('Restaurar padrão'));
    reset?.click();
    expect(usePrefsStore().font).toBe('sora');
    w.unmount();
  });
});
