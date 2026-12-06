// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import pt from '../../../locales/pt.yml';
import type { VkInput } from '../kit/define-vk-tool';
import type { VkItemResult } from '../kit/job-runner';
import { resetToasts } from '../kit/toasts';
import { fakeConfig, fakeMessages, deferred } from './fake-tool';
import { setup } from './parts/test-utils';
import TemplateTexto from './TemplateTexto.vue';

const i18n = () => createI18n({ legacy: false, locale: 'pt', messages: { pt: { ...pt, tools: { ...(pt as { tools: object }).tools, ...fakeMessages.tools } } } } as never);
const upper = vi.fn<(i: VkInput, o: Record<string, unknown>) => Promise<VkItemResult>>(async (i) => ({ id: i.id, status: 'ok', text: (i.text ?? '').toUpperCase() }));

let w: ReturnType<typeof mountIt>;
function mountIt(extra = {}) {
  return mount(TemplateTexto, { props: { config: fakeConfig({ template: 'texto', run: upper, ...extra }) }, attachTo: document.body, global: { plugins: [i18n()] } });
}

beforeEach(() => {
  setup();
  resetToasts();
  upper.mockClear();
  vi.useFakeTimers();
});
afterEach(() => {
  w?.unmount();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('TemplateTexto', () => {
  it('with a button: runs only on click and shows the result with copy and download', async () => {
    w = mountIt();
    await w.get('textarea').setValue('olá');
    vi.advanceTimersByTime(1000);
    expect(upper).not.toHaveBeenCalled();
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    expect(upper).toHaveBeenCalledTimes(1);
    expect((w.get('[data-test="output"] textarea').element as HTMLTextAreaElement).value).toBe('OLÁ');
    expect(w.find('[data-test="copy"]').exists()).toBe(true);
    expect(w.find('[data-test="save"]').exists()).toBe(true);
  });

  it('live: runs after 250 ms without typing, once for a burst of keystrokes', async () => {
    w = mountIt({ live: true });
    await w.get('textarea').setValue('a');
    await w.get('textarea').setValue('ab');
    vi.advanceTimersByTime(249);
    expect(upper).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    await flushPromises();
    expect(upper).toHaveBeenCalledTimes(1);
    expect(upper.mock.calls[0][0].text).toBe('ab');
    expect(w.find('[data-test="run"]').exists()).toBe(false);
  });

  it('live: changing an option runs again', async () => {
    w = mountIt({ live: true });
    await w.get('textarea').setValue('a');
    vi.advanceTimersByTime(300);
    await flushPromises();
    await w.findAll('[role="radio"]')[1].trigger('click');
    vi.advanceTimersByTime(300);
    await flushPromises();
    expect(upper).toHaveBeenCalledTimes(2);
    expect(upper.mock.calls[1][1]).toEqual({ nivel: 'forte' });
  });

  it('hides the input for tools without input', () => {
    w = mountIt({ noInput: true });
    expect(w.find('[data-test="input"]').exists()).toBe(false);
    expect(w.find('[data-test="run"]').exists()).toBe(true);
  });

  it('explains an error result in plain words', async () => {
    w = mountIt({ run: async (i: VkInput) => ({ id: i.id, status: 'error', error: { code: 'quebrado' } }), errors: ['quebrado'] });
    await w.get('textarea').setValue('x');
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    expect(w.text()).toContain('o arquivo está quebrado.');
    expect(w.text()).toContain('baixe de novo.');
  });

  it('copy falls back to a notice when the clipboard is not available', async () => {
    vi.stubGlobal('navigator', {});
    w = mountIt();
    await w.get('textarea').setValue('x');
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    await w.get('[data-test="copy"]').trigger('click');
    await flushPromises();
    expect(w.text()).not.toContain('Copiado');
  });

  it('button mode: after a run, editing the text or an option marks the output out of date', async () => {
    w = mountIt();
    await w.get('textarea').setValue('a');
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="stale"]').exists()).toBe(false);
    expect(w.get('[data-test="run"]').text()).toBe('Processar');
    await w.get('textarea').setValue('ab');
    expect(w.get('[data-test="stale"]').text()).toContain('mudaram');
    expect(w.get('[data-test="run"]').text()).toBe('Processar de novo');
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="stale"]').exists()).toBe(false);
    await w.findAll('[role="radio"]')[1].trigger('click');
    expect(w.find('[data-test="stale"]').exists()).toBe(true);
  });

  it('live mode: a slow earlier run never overwrites the newer result', async () => {
    const slow = deferred<VkItemResult>();
    let calls = 0;
    w = mountIt({ live: true, run: async (i: VkInput) => (++calls === 1 ? slow.promise : { id: i.id, status: 'ok', text: 'NOVO' }) });
    await w.get('textarea').setValue('a');
    vi.advanceTimersByTime(300);
    await w.get('textarea').setValue('ab');
    vi.advanceTimersByTime(300);
    await flushPromises();
    slow.resolve({ id: 'texto', status: 'ok', text: 'VELHO' });
    await flushPromises();
    expect((w.get('[data-test="output"] textarea').element as HTMLTextAreaElement).value).toBe('NOVO');
  });

  it('live without input runs once at the start', async () => {
    w = mountIt({ live: true, noInput: true });
    await flushPromises();
    expect(upper).toHaveBeenCalledTimes(1);
    expect(w.find('[data-test="output"]').exists()).toBe(true);
  });
});
