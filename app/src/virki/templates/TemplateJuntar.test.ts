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
import TemplateJuntar from './TemplateJuntar.vue';

const i18n = () => createI18n({ legacy: false, locale: 'pt', messages: { pt: { ...pt, tools: { ...(pt as { tools: object }).tools, ...fakeMessages.tools } } } } as never);
const pdf = (name: string) => new File([new Uint8Array(10)], name, { type: 'application/pdf' });
let w: ReturnType<typeof mountIt>;
let clicked: string[] = [];
const run = vi.fn<(i: VkInput) => Promise<VkItemResult>>(async (i) => ({ id: i.id, status: 'ok', name: 'junto.pdf', blob: new Blob(['x']) }));

function mountIt() {
  return mount(TemplateJuntar, { props: { config: fakeConfig({ template: 'juntar', run }) }, attachTo: document.body, global: { plugins: [i18n()] } });
}
const add = async (...files: File[]) => {
  w.findComponent(DropZone).vm.$emit('files', files);
  await flushPromises();
};
const names = () => w.findAll('[data-item-id] .vk-sort-label').map((n) => n.text());

beforeEach(() => {
  setup();
  resetToasts();
  run.mockClear();
  clicked = [];
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push(this.download);
  });
});
afterEach(() => {
  w?.unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('TemplateJuntar', () => {
  it('starts empty with the run disabled; one file is not enough to merge', async () => {
    w = mountIt();
    expect(w.get('[data-test="run"]').attributes('disabled')).toBeDefined();
    await add(pdf('a.pdf'));
    expect(w.get('[data-test="run"]').attributes('disabled')).toBeDefined();
    expect(w.text()).toContain('pelo menos 2');
  });

  it('merges in the order shown, after reordering with the keyboard buttons, into one download', async () => {
    w = mountIt();
    await add(pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf'));
    await w.findAll('[data-item-id]')[2].get('[data-test="up"]').trigger('click');
    expect(names()).toEqual(['a.pdf', 'c.pdf', 'b.pdf']);
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    expect(run.mock.calls[0][0].files?.map((f) => f.name)).toEqual(['a.pdf', 'c.pdf', 'b.pdf']);
    await w.get('[data-test="download-one"]').trigger('click');
    expect(clicked).toEqual(['junto.pdf']);
  });

  it('reordering after the result makes it out of date', async () => {
    w = mountIt();
    await add(pdf('a.pdf'), pdf('b.pdf'));
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    await w.findAll('[data-item-id]')[0].get('[data-test="down"]').trigger('click');
    expect(w.find('[data-test="rerun"]').exists()).toBe(true);
    expect(w.find('[data-test="download-one"]').exists()).toBe(false);
  });

  it('removing a file can be undone and returns to the same position', async () => {
    w = mountIt();
    await add(pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf'));
    await w.findAll('[data-item-id]')[1].get('[data-test="remove"]').trigger('click');
    expect(names()).toEqual(['a.pdf', 'c.pdf']);
    const { useToasts } = await import('../kit/toasts');
    useToasts().undoLast();
    await flushPromises();
    expect(names()).toEqual(['a.pdf', 'b.pdf', 'c.pdf']);
  });

  it('warns before leaving while not downloaded', async () => {
    w = mountIt();
    await add(pdf('a.pdf'), pdf('b.pdf'));
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });

  it('undoing several removals, in either order, puts every file back where it was', async () => {
    w = mountIt();
    await add(pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf'), pdf('d.pdf'));
    const { useToasts } = await import('../kit/toasts');
    await w.findAll('[data-item-id]')[1].get('[data-test="remove"]').trigger('click');
    await w.findAll('[data-item-id]')[1].get('[data-test="remove"]').trigger('click');
    expect(names()).toEqual(['a.pdf', 'd.pdf']);
    const t = useToasts();
    t.undoById(t.toasts.value.find((x) => x.label.includes('b.pdf'))!.id);
    await flushPromises();
    t.undoById(t.toasts.value.find((x) => x.label.includes('c.pdf') && !x.leaving)!.id);
    await flushPromises();
    expect(names()).toEqual(['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf']);
  });

  it('a file dragged in from outside does not reorder the list', async () => {
    w = mountIt();
    await add(pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf'));
    await w.findAll('[data-item-id]')[0].trigger('drop');
    expect(names()).toEqual(['a.pdf', 'b.pdf', 'c.pdf']);
  });

  it('with fewer than 2 files left after a result, the run button is disabled', async () => {
    w = mountIt();
    await add(pdf('a.pdf'), pdf('b.pdf'));
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    await w.findAll('[data-item-id]')[0].get('[data-test="remove"]').trigger('click');
    expect(w.get('[data-test="rerun"]').attributes('disabled')).toBeDefined();
  });

  it('removing a file again right after undoing it keeps the second undo working', async () => {
    vi.useFakeTimers();
    w = mountIt();
    await add(pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf'));
    const { useToasts } = await import('../kit/toasts');
    await w.findAll('[data-item-id]')[1].get('[data-test="remove"]').trigger('click');
    useToasts().undoLast();
    await flushPromises();
    await w.findAll('[data-item-id]')[1].get('[data-test="remove"]').trigger('click');
    await vi.advanceTimersByTimeAsync(400);
    useToasts().undoLast();
    await flushPromises();
    expect(names()).toEqual(['a.pdf', 'b.pdf', 'c.pdf']);
    vi.useRealTimers();
  });
});

describe('TemplateJuntar with an engine', () => {
  it('downloads the engine before merging, and a failed download can be retried by pressing run again', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const { clearEngineCache } = await import('../kit/engines');
    clearEngineCache();
    w = mount(TemplateJuntar, { props: { config: fakeConfig({ template: 'juntar', engine: 'qpdf', run }) }, attachTo: document.body, global: { plugins: [i18n()] } });
    await add(pdf('a.pdf'), pdf('b.pdf'));
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="engine-retry"]').exists()).toBe(true);
    expect(run).not.toHaveBeenCalled();
    fetchMock.mockImplementation(async () => new Response(new Uint8Array(4)));
    await w.get('[data-test="run"]').trigger('click');
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(1));
  });
});

describe('TemplateJuntar preview (Task 8: merge-audio)', () => {
  it('plays the result when the tool asks for a preview, and marks it out of date after reordering', async () => {
    w = mount(TemplateJuntar, { props: { config: fakeConfig({ template: 'juntar', run, preview: 'audio' }) }, attachTo: document.body, global: { plugins: [i18n()] } });
    await add(pdf('a.pdf'), pdf('b.pdf'));
    expect(w.find('[data-test="preview"]').exists()).toBe(false);
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-test="preview"] audio').attributes('src')).toBe('blob:x');
    expect(w.get('[data-test="preview"]').attributes('data-stale')).toBeUndefined();
    await w.findAll('[data-item-id]')[0].get('[data-test="down"]').trigger('click');
    expect(w.get('[data-test="preview"]').attributes('data-stale')).toBe('true');
  });
});

describe('TemplateJuntar with an engine (Task 8: merge-audio)', () => {
  const addTwo = () => add(pdf('a.pdf'), pdf('b.pdf'));
  const press = async () => {
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
  };
  const withEngine = async () => {
    (await import('../kit/engines')).clearEngineCache();
    w = mount(TemplateJuntar, { props: { config: fakeConfig({ template: 'juntar', run, engine: 'qpdf' }) }, attachTo: document.body, global: { plugins: [i18n()] } });
    await addTwo();
  };

  it('downloads the engine before running, and pressing run again retries a failed download', async () => {
    const fetch = vi.fn<() => Promise<Response>>(async () => new Response(null, { status: 500 }));
    vi.stubGlobal('fetch', fetch);
    await withEngine();
    await press();
    await vi.waitFor(() => expect(w.find('[data-test="engine-retry"]').exists()).toBe(true));
    expect(run).not.toHaveBeenCalled();
    fetch.mockImplementation(async () => new Response(new Uint8Array([1])));
    await press();
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    expect(w.find('[data-test="engine-retry"]').exists()).toBe(false);
  });
});
