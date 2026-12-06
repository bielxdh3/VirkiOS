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
import TemplateDados from './TemplateDados.vue';

const i18n = () => createI18n({ legacy: false, locale: 'pt', messages: { pt: { ...pt, tools: { ...(pt as { tools: object }).tools, ...fakeMessages.tools } } } } as never);
const dataset = { columns: ['nome', 'idade'], rows: [['Ana', '30'], ['Beto', '41'], ['Cris', '25']] };
const run = vi.fn<(i: VkInput) => Promise<VkItemResult>>(async (i) => ({ id: i.id, status: 'ok', name: 'dados.csv', blob: new Blob(['x']) }));
let w: ReturnType<typeof mountIt>;
let clicked: string[] = [];

function mountIt(extra = {}) {
  return mount(TemplateDados, { props: { config: fakeConfig({ template: 'dados', run, data: { load: async () => structuredClone(dataset) }, ...extra }) }, attachTo: document.body, global: { plugins: [i18n()] } });
}
async function load() {
  w.findComponent(DropZone).vm.$emit('files', [new File(['a'], 'dados.csv', { type: 'text/csv' })]);
  await flushPromises();
}
const cell = (r: number, c: number) => w.get(`[data-cell="${r}-${c}"]`);
async function edit(r: number, c: number, value: string) {
  await cell(r, c).trigger('click');
  const input = w.get('[data-editing] input');
  await input.setValue(value);
  await input.trigger('keydown', { key: 'Enter' });
  await flushPromises();
}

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

describe('TemplateDados', () => {
  it('shows the loaded data as a table with its columns', async () => {
    w = mountIt();
    await load();
    expect(w.text()).toContain('nome');
    expect(cell(0, 0).text()).toBe('Ana');
    expect(w.find('[data-test="dirty"]').exists()).toBe(false);
  });

  it('editing a cell marks "alterações não salvas" and Esc cancels the edit', async () => {
    w = mountIt();
    await load();
    await edit(1, 0, 'Beatriz');
    expect(cell(1, 0).text()).toBe('Beatriz');
    expect(w.get('[data-test="dirty"]').text()).toContain('não salvas');
    await cell(0, 0).trigger('click');
    await w.get('[data-editing] input').setValue('xxx');
    await w.get('[data-editing] input').trigger('keydown', { key: 'Escape' });
    expect(cell(0, 0).text()).toBe('Ana');
  });

  it('saving sends the edited data to the tool, clears the mark and offers the download', async () => {
    w = mountIt();
    await load();
    await edit(0, 1, '31');
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    expect(run.mock.calls[0][0].dataset?.rows[0]).toEqual(['Ana', '31']);
    expect(w.find('[data-test="dirty"]').exists()).toBe(false);
    await w.get('[data-test="download-one"]').trigger('click');
    expect(clicked).toEqual(['dados.csv']);
  });

  it('editing after saving marks the changes again and warns before leaving', async () => {
    w = mountIt();
    await load();
    await edit(0, 1, '31');
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    await w.get('[data-test="download-one"]').trigger('click');
    const leave = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
    expect(leave()).toBe(false);
    await edit(2, 0, 'Carla');
    expect(w.find('[data-test="dirty"]').exists()).toBe(true);
    expect(leave()).toBe(true);
  });

  it('a file the tool cannot read is explained', async () => {
    w = mountIt({ data: { load: async () => { throw new Error('bad csv'); } } });
    await load();
    expect(w.text()).toContain('O que aconteceu');
  });

  const other = { columns: ['x'], rows: [['novo']] };
  const loadOther = async () => {
    w.findComponent(DropZone).vm.$emit('files', [new File(['b'], 'outro.csv', { type: 'text/csv' })]);
    await flushPromises();
  };

  it('opening another file with unsaved edits asks first and keeps the edited table meanwhile', async () => {
    let n = 0;
    w = mountIt({ data: { load: async () => structuredClone(n++ === 0 ? dataset : other) } });
    await load();
    await edit(0, 0, 'Mudou');
    await loadOther();
    expect(w.get('[data-test="discard-ask"]').text()).toContain('alterações não salvas');
    expect(cell(0, 0).text()).toBe('Mudou');
    await w.get('[data-test="discard-keep"]').trigger('click');
    expect(w.find('[data-test="discard-ask"]').exists()).toBe(false);
    expect(cell(0, 0).text()).toBe('Mudou');
  });

  it('confirming discards the edits and opens the new file; the new table is not marked as changed', async () => {
    let n = 0;
    w = mountIt({ data: { load: async () => structuredClone(n++ === 0 ? dataset : other) } });
    await load();
    await edit(0, 0, 'Mudou');
    await loadOther();
    await w.get('[data-test="discard-yes"]').trigger('click');
    await flushPromises();
    expect(cell(0, 0).text()).toBe('novo');
    expect(w.find('[data-test="dirty"]').exists()).toBe(false);
  });

  it('after saving there is nothing unsaved, so a new file opens at once', async () => {
    let n = 0;
    w = mountIt({ data: { load: async () => structuredClone(n++ === 0 ? dataset : other) } });
    await load();
    await edit(0, 0, 'Mudou');
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    await loadOther();
    expect(w.find('[data-test="discard-ask"]').exists()).toBe(false);
    expect(cell(0, 0).text()).toBe('novo');
    expect(w.find('[data-test="dirty"]').exists()).toBe(false);
  });

  it('without unsaved edits a new file opens at once', async () => {
    let n = 0;
    w = mountIt({ data: { load: async () => structuredClone(n++ === 0 ? dataset : other) } });
    await load();
    await loadOther();
    expect(w.find('[data-test="discard-ask"]').exists()).toBe(false);
    expect(cell(0, 0).text()).toBe('novo');
  });
});
