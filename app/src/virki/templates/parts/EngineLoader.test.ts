// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearEngineCache } from '../../kit/engines';
import EngineLoader from './EngineLoader.vue';
import { i18nPlugin, setup } from './test-utils';

const body = (chunks: number[][]) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      chunks.forEach((x) => c.enqueue(new Uint8Array(x)));
      c.close();
    },
  });
const mountIt = () => mount(EngineLoader, { props: { engine: 'qpdf' as const }, attachTo: document.body, global: { plugins: [i18nPlugin()] } });

beforeEach(() => {
  setup();
  clearEngineCache();
  vi.unstubAllGlobals();
});

describe('EngineLoader', () => {
  it('shows the one-time download message with the size, then emits ready', async () => {
    let release: () => void = () => {};
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(() => new Promise<Response>((resolve) => { release = () => resolve(new Response(body([[1, 2, 3]]), { headers: { 'content-length': '3' } })); })));
    const w = mountIt();
    await flushPromises();
    expect(w.text()).toContain('precisa baixar');
    expect(w.text()).toContain('2 MB');
    expect(w.find('[role="progressbar"]').exists()).toBe(true);
    release();
    await flushPromises();
    expect(w.emitted('ready')).toHaveLength(1);
    expect(w.find('.vk-engine').exists()).toBe(false);
    w.unmount();
  });

  it('emits ready at once, with no message, when the engine is already cached', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(body([[1]]))));
    const first = mountIt();
    await flushPromises();
    first.unmount();
    const w = mountIt();
    await flushPromises();
    expect(w.emitted('ready')).toHaveLength(1);
    expect(w.find('.vk-engine').exists()).toBe(false);
    w.unmount();
  });

  it('cancel by the user emits cancel and shows no error', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>((_url, init) => new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))));
    const w = mountIt();
    await flushPromises();
    await w.get('[data-test="engine-cancel"]').trigger('click');
    await flushPromises();
    expect(w.emitted('cancel')).toHaveLength(1);
    expect(w.emitted('fail')).toBeUndefined();
    expect(w.find('[data-test="engine-retry"]').exists()).toBe(false);
    w.unmount();
  });

  it('a failed download (404) is explained in plain words, emits fail, and can be retried', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const w = mountIt();
    await flushPromises();
    expect(w.emitted('fail')?.[0]).toEqual([expect.stringContaining('404')]);
    expect(w.emitted('cancel')).toBeUndefined();
    expect(w.get('.vk-why').text()).toContain('O que aconteceu');
    expect(w.get('.vk-why').text()).toContain('O que fazer');
    fetchMock.mockImplementation(async () => new Response(body([[1]])));
    await w.get('[data-test="engine-retry"]').trigger('click');
    await flushPromises();
    expect(w.emitted('ready')).toHaveLength(1);
    w.unmount();
  });
});
