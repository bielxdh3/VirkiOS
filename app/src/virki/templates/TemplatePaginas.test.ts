// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import pt from '../../../locales/pt.yml';
import type { VkInput } from '../kit/define-vk-tool';
import type { VkItemResult } from '../kit/job-runner';
import { resetToasts } from '../kit/toasts';
import { fakeConfig, fakeMessages } from './fake-tool';
import DropZone from './parts/DropZone.vue';
import { setup } from './parts/test-utils';
import TemplatePaginas from './TemplatePaginas.vue';

vi.mock('./parts/pdf-thumbs', () => ({
  openPdf: vi.fn<() => Promise<unknown>>(async () => ({ numPages: 6, renderPage: async () => {}, destroy: () => {} })),
}));

const i18n = () => createI18n({ legacy: false, locale: 'pt', messages: { pt: { ...pt, tools: { ...(pt as { tools: object }).tools, ...fakeMessages.tools } } } } as never);
const run = vi.fn<(i: VkInput) => Promise<VkItemResult>>(async (i) => ({ id: i.id, status: 'ok', name: 'paginas.pdf', blob: new Blob(['x']) }));
let w: ReturnType<typeof mountIt>;

function mountIt() {
  return mount(TemplatePaginas, { props: { config: fakeConfig({ template: 'paginas', run }) }, attachTo: document.body, global: { plugins: [i18n()] } });
}
async function load() {
  w.findComponent(DropZone).vm.$emit('files', [new File([new Uint8Array(10)], 'doc.pdf', { type: 'application/pdf' })]);
  await flushPromises();
}
const cell = (n: number) => w.get(`[data-page="${n}"]`);
const rangeInput = () => w.get('[data-test="range"] input');

beforeEach(() => {
  setup();
  resetToasts();
  run.mockClear();
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
});
afterEach(() => {
  w?.unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('TemplatePaginas', () => {
  it('shows one cell per page after loading a PDF', async () => {
    w = mountIt();
    await load();
    expect(w.findAll('[data-page]')).toHaveLength(6);
  });

  it('selecting cells fills the range field, and typing a range selects the cells', async () => {
    w = mountIt();
    await load();
    await cell(1).get('[data-test="select"]').trigger('click');
    await cell(2).get('[data-test="select"]').trigger('click');
    await cell(5).get('[data-test="select"]').trigger('click');
    expect((rangeInput().element as HTMLInputElement).value).toBe('1-2,5');
    await rangeInput().setValue('3-4');
    expect(cell(3).get('[data-test="select"]').attributes('aria-pressed')).toBe('true');
    expect(cell(4).get('[data-test="select"]').attributes('aria-pressed')).toBe('true');
    expect(cell(1).get('[data-test="select"]').attributes('aria-pressed')).toBe('false');
  });

  it('clicks in the same tick all count (nothing is lost while the parent has not re-rendered)', async () => {
    w = mountIt();
    await load();
    (cell(1).get('[data-test="select"]').element as HTMLElement).click();
    (cell(2).get('[data-test="select"]').element as HTMLElement).click();
    (cell(4).get('[data-test="select"]').element as HTMLElement).click();
    await flushPromises();
    expect((rangeInput().element as HTMLInputElement).value).toBe('1-2,4');
  });

  it('a range outside the document is explained and ignored', async () => {
    w = mountIt();
    await load();
    await rangeInput().setValue('2,9');
    expect(w.get('[data-test="range-error"]').text()).toContain('9');
    expect(cell(2).get('[data-test="select"]').attributes('aria-pressed')).toBe('true');
  });

  it('rotating and deleting pages are sent to the tool in the final order', async () => {
    w = mountIt();
    await load();
    await cell(2).get('[data-test="rotate"]').trigger('click');
    await cell(3).get('[data-test="delete"]').trigger('click');
    await cell(1).get('[data-test="right"]').trigger('click');
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    const sent = run.mock.calls[0][0].pages;
    expect(sent?.map((p) => p.number)).toEqual([2, 1, 4, 5, 6]);
    expect(sent?.find((p) => p.number === 2)?.rotation).toBe(90);
  });

  it('changing the pages after the result makes it out of date', async () => {
    w = mountIt();
    await load();
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    await cell(1).get('[data-test="rotate"]').trigger('click');
    expect(w.find('[data-test="rerun"]').exists()).toBe(true);
  });

  it('thumbnails are drawn even when IntersectionObserver does not exist', async () => {
    const { openPdf } = await import('./parts/pdf-thumbs');
    const render = vi.fn<() => Promise<void>>(async () => {});
    vi.mocked(openPdf).mockResolvedValueOnce({ numPages: 2, renderPage: render, destroy: () => {} } as never);
    vi.stubGlobal('IntersectionObserver', undefined);
    w = mountIt();
    await load();
    expect(render).toHaveBeenCalledTimes(2);
  });
});
