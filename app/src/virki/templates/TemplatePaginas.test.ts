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

  it('replacing the PDF draws the new thumbnails (nothing is kept from the old document)', async () => {
    const { openPdf } = await import('./parts/pdf-thumbs');
    const first = vi.fn<() => Promise<void>>(async () => {});
    const second = vi.fn<() => Promise<void>>(async () => {});
    vi.mocked(openPdf).mockResolvedValueOnce({ numPages: 2, renderPage: first, destroy: () => {} } as never).mockResolvedValueOnce({ numPages: 2, renderPage: second, destroy: () => {} } as never);
    vi.stubGlobal('IntersectionObserver', undefined);
    w = mountIt();
    await load();
    await load();
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(2);
  });

  it('a page dragged in from outside does not move a page', async () => {
    w = mountIt();
    await load();
    await cell(3).trigger('drop');
    expect(w.findAll('[data-page]').map((c) => c.attributes('data-page'))).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('a PDF that needs a password says so', async () => {
    const { openPdf } = await import('./parts/pdf-thumbs');
    vi.mocked(openPdf).mockRejectedValueOnce(Object.assign(new Error('No password given'), { name: 'PasswordException' }));
    w = mountIt();
    await load();
    expect(w.text()).toContain('trancou');
  });

  it('deleting a page shows an undo notice and undoing puts the page (and its selection) back in the same place', async () => {
    w = mountIt();
    await load();
    await cell(3).get('[data-test="select"]').trigger('click');
    await cell(3).get('[data-test="delete"]').trigger('click');
    expect(w.findAll('[data-page]').map((c) => c.attributes('data-page'))).toEqual(['1', '2', '4', '5', '6']);
    expect((rangeInput().element as HTMLInputElement).value).toBe('');
    const { useToasts } = await import('../kit/toasts');
    expect(useToasts().toasts.value[0].label).toContain('3');
    useToasts().undoLast();
    await flushPromises();
    expect(w.findAll('[data-page]').map((c) => c.attributes('data-page'))).toEqual(['1', '2', '3', '4', '5', '6']);
    expect((rangeInput().element as HTMLInputElement).value).toBe('3');
  });

  it('several deleted pages come back in order whichever undo comes first', async () => {
    w = mountIt();
    await load();
    await cell(2).get('[data-test="delete"]').trigger('click');
    await cell(3).get('[data-test="delete"]').trigger('click');
    const { useToasts } = await import('../kit/toasts');
    const t = useToasts();
    t.undoById(t.toasts.value.find((x) => x.label.includes('2') && !x.leaving)!.id);
    await flushPromises();
    t.undoById(t.toasts.value.find((x) => x.label.includes('3') && !x.leaving)!.id);
    await flushPromises();
    expect(w.findAll('[data-page]').map((c) => c.attributes('data-page'))).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('a deleted page is not sent to the tool, and after the notice is gone it cannot come back', async () => {
    vi.useFakeTimers();
    w = mountIt();
    await load();
    await cell(2).get('[data-test="delete"]').trigger('click');
    await w.get('[data-test="run"]').trigger('click');
    await vi.advanceTimersByTimeAsync(10);
    await flushPromises();
    expect(run.mock.calls.at(-1)?.[0].pages?.map((p) => p.number)).toEqual([1, 3, 4, 5, 6]);
    await vi.advanceTimersByTimeAsync(6000);
    const { useToasts } = await import('../kit/toasts');
    expect(useToasts().undoLast()).toBe(false);
    expect(w.findAll('[data-page]')).toHaveLength(5);
    vi.useRealTimers();
  });

  it('undoing a delete gives back the same pages, so a result made before is not out of date', async () => {
    w = mountIt();
    await load();
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    await cell(2).get('[data-test="delete"]').trigger('click');
    expect(w.find('[data-test="rerun"]').exists()).toBe(true);
    const { useToasts } = await import('../kit/toasts');
    useToasts().undoLast();
    await flushPromises();
    expect(w.find('[data-test="rerun"]').exists()).toBe(false);
  });
});
