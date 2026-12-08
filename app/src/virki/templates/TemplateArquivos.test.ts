// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import pt from '../../../locales/pt.yml';
import type { VkInput } from '../kit/define-vk-tool';
import type { VkItemResult } from '../kit/job-runner';
import { resetToasts } from '../kit/toasts';
import { fakeConfig, fakeMessages, deferred } from './fake-tool';
import DropZone from './parts/DropZone.vue';
import { setup } from './parts/test-utils';
import TemplateArquivos from './TemplateArquivos.vue';

const i18n = () => createI18n({ legacy: false, locale: 'pt', messages: { pt: { ...pt, tools: { ...(pt as { tools: object }).tools, ...fakeMessages.tools } } } } as never);
const pdf = (name = 'a.pdf', size = 10) => new File([new Uint8Array(size)], name, { type: 'application/pdf' });

let clicked: string[] = [];
let w: ReturnType<typeof mountIt>;

function mountIt(config = fakeConfig()) {
  return mount(TemplateArquivos, { props: { config }, attachTo: document.body, global: { plugins: [i18n()] } });
}
const add = async (...files: File[]) => {
  w.findComponent(DropZone).vm.$emit('files', files);
  await flushPromises();
};
const button = (test: string) => w.get(`[data-test="${test}"]`);
const rows = () => w.findAll('[data-file-id]');

beforeEach(() => {
  setup();
  resetToasts();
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
  vi.useRealTimers();
});

describe('TemplateArquivos', () => {
  it('starts empty: big drop zone and a disabled button that says what to add', () => {
    w = mountIt();
    expect(w.find('.vk-drop-big').exists()).toBe(true);
    expect(button('run').attributes('disabled')).toBeDefined();
    expect(w.text()).toContain('Adicione um PDF para começar.');
    expect(rows()).toHaveLength(0);
  });

  it('empty -> one file -> process -> download', async () => {
    const run = vi.fn<(i: VkInput, o: Record<string, unknown>) => Promise<VkItemResult>>(async (i) => ({ id: i.id, status: 'ok', name: 'a-menor.pdf', blob: new Blob(['x']), bytesBefore: 10, bytesAfter: 5 }));
    w = mountIt(fakeConfig({ run }));
    await add(pdf());
    expect(rows()).toHaveLength(1);
    expect(w.find('.vk-drop-big').exists()).toBe(false);
    expect(button('run').text()).toBe('Processar');
    await button('run').trigger('click');
    await flushPromises();
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][1]).toEqual({ nivel: 'leve' });
    expect(rows()[0].attributes('data-status')).toBe('done');
    expect(button('download-one').text()).toBe('Baixar PDF');
    await button('download-one').trigger('click');
    expect(clicked).toEqual(['a-menor.pdf']);
  });

  it('two files: one locked and one broken are explained, the rest still goes through', async () => {
    const run = vi.fn<(i: VkInput) => Promise<VkItemResult>>(async (i) => {
      if (i.file?.name === 'trancado.pdf') {
        return { id: i.id, status: 'locked', error: { code: i.password ? 'wrong-password' : 'locked' } };
      }
      if (i.file?.name === 'quebrado.pdf') {
        return { id: i.id, status: 'error', error: { code: 'quebrado', details: 'xref' } };
      }
      return { id: i.id, status: 'ok', name: 'bom.pdf', blob: new Blob(['x']) };
    });
    w = mountIt(fakeConfig({ run, errors: ['quebrado'] }));
    await add(pdf('bom.pdf'), pdf('trancado.pdf'), pdf('quebrado.pdf'));
    await button('run').trigger('click');
    await flushPromises();
    const status = Object.fromEntries(rows().map((r) => [r.attributes('data-file-id'), r.attributes('data-status')]));
    expect((Object.values(status) as string[]).sort((a, b) => a.localeCompare(b))).toEqual(['done', 'error', 'locked']);
    expect(w.text()).toContain('o arquivo está quebrado.');
    expect(w.get('[data-test="locked"]').text()).toBe('1 arquivo precisa de senha');
    expect(w.get('[data-test="failed"]').text()).toBe('1 arquivo não pôde ser lido');
    expect(w.find('[data-test="download-one"]').exists()).toBe(true);
    // unlock with a wrong password: the row says so
    await w.get('[data-status="locked"] input').setValue('errada');
    await w.get('[data-status="locked"] [data-test="unlock"]').trigger('click');
    await flushPromises();
    expect(run.mock.calls.at(-1)?.[0].password).toBe('errada');
    expect(w.get('[data-status="locked"]').text()).toContain('senha incorreta');
  });

  it.each([1, 2])('after an option error on %d file(s), fixing the option offers to run again', async (count) => {
    const run = vi.fn<(i: VkInput, o: Record<string, unknown>) => Promise<VkItemResult>>(async (i, o) =>
      o.nivel === 'forte' ? { id: i.id, status: 'ok', name: 'ok.pdf', blob: new Blob(['x']) } : { id: i.id, status: 'error', error: { code: 'quebrado' } });
    w = mountIt(fakeConfig({ run, errors: ['quebrado'] }));
    await add(...Array.from({ length: count }, (_, n) => pdf(`${n}.pdf`)));
    await button('run').trigger('click');
    await flushPromises();
    await w.findAll('[role="radio"]')[1].trigger('click');
    expect(button('rerun').attributes('disabled')).toBeUndefined();
    await button('rerun').trigger('click');
    await flushPromises();
    expect(run).toHaveBeenCalledTimes(count * 2);
    expect(rows().map((r) => r.attributes('data-status'))).toEqual(Array.from({ length: count }, () => 'done'));
  });

  it('changing an option after the result makes it stale: "Processar de novo", no download', async () => {
    w = mountIt();
    await add(pdf());
    await button('run').trigger('click');
    await flushPromises();
    await w.findAll('[role="radio"]')[1].trigger('click');
    expect(button('rerun').text()).toBe('Processar de novo');
    expect(button('stale').text()).toBe('Opções mudaram');
    expect(w.find('[data-test="rerun"]').exists()).toBe(true);
    expect(w.find('[data-test="download-one"]').exists()).toBe(false);
    await button('rerun').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="download-one"]').exists()).toBe(true);
  });

  it('cancel in the middle aborts the running item and puts it back to pending', async () => {
    const gate = deferred<VkItemResult>();
    let signal: AbortSignal | undefined;
    w = mountIt(fakeConfig({ run: async (_i, _o, ctx) => { signal = ctx.signal; return gate.promise; } }));
    await add(pdf());
    await button('run').trigger('click');
    await flushPromises();
    expect(rows()[0].attributes('data-status')).toBe('running');
    expect(w.find('[data-file-id] [data-test="remove"]').exists()).toBe(false);
    expect(w.text()).toContain('Processando 1 de 1…');
    await button('cancel').trigger('click');
    await flushPromises();
    expect(signal?.aborted).toBe(true);
    expect(rows()[0].attributes('data-status')).toBe('pending');
    expect(button('run').text()).toBe('Processar');
  });

  it('asks before leaving while a task runs or results are not downloaded, and not after', async () => {
    const gate = deferred<VkItemResult>();
    w = mountIt(fakeConfig({ run: async (i) => { await gate.promise; return { id: i.id, status: 'ok', name: 'a.pdf', blob: new Blob(['x']) }; } }));
    const leave = () => {
      const e = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(leave()).toBe(false);
    await add(pdf());
    expect(leave()).toBe(false);
    await button('run').trigger('click');
    await flushPromises();
    expect(leave()).toBe(true);
    gate.resolve({ id: 'x', status: 'ok' });
    await flushPromises();
    expect(leave()).toBe(true);
    await button('download-one').trigger('click');
    expect(leave()).toBe(false);
  });

  it('the drop zone grows again only after the last removed row has left', async () => {
    vi.useFakeTimers();
    w = mountIt();
    await add(pdf());
    await w.get('[data-test="remove"]').trigger('click');
    expect(w.find('.vk-drop-big').exists()).toBe(false);
    vi.advanceTimersByTime(1100);
    await flushPromises();
    expect(w.find('.vk-drop-big').exists()).toBe(true);
  });

  it('names the second file when the tool has a secondFile option', () => {
    w = mountIt(fakeConfig({ options: [{ kind: 'secondFile', key: 'extra' }] }));
    expect(w.text()).toContain('Outro arquivo');
    expect(w.text()).toContain('Nenhum arquivo escolhido');
  });

  it('shows a preview of the first result when the tool asks for one', async () => {
    w = mountIt(fakeConfig({ preview: 'image' }));
    await add(pdf());
    await button('run').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="preview"] img').exists()).toBe(true);
  });

  it('remove, change an option, undo: the result comes back stale', async () => {
    w = mountIt();
    await add(pdf());
    await button('run').trigger('click');
    await flushPromises();
    await w.get('[data-test="remove"]').trigger('click');
    await w.findAll('[role="radio"]')[1].trigger('click');
    const { useToasts } = await import('../kit/toasts');
    useToasts().undoLast();
    await flushPromises();
    expect(w.find('[data-test="rerun"]').exists()).toBe(true);
  });

  it('a removed file is left out of "Baixar todos" and an undone one is back in', async () => {
    w = mountIt();
    await add(pdf('um.pdf'), pdf('dois.pdf'));
    await button('run').trigger('click');
    await flushPromises();
    await w.get('[data-file-id] [data-test="remove"]').trigger('click');
    vi.useFakeTimers();
    await button('download-one').trigger('click');
    expect(clicked).toHaveLength(1);
    const { useToasts } = await import('../kit/toasts');
    useToasts().undoLast();
    await flushPromises();
    expect(w.find('[data-test="download-all"]').exists()).toBe(true);
  });

  it('a queued file removed during a run is not processed', async () => {
    const seen: string[] = [];
    const gate = deferred<VkItemResult>();
    w = mountIt(fakeConfig({ run: async (i) => { seen.push(i.file?.name ?? ''); if (i.file?.name === 'um.pdf' || i.file?.name === 'dois.pdf') { await gate.promise; } return { id: i.id, status: 'ok', name: 'x.pdf', blob: new Blob(['x']) }; } }));
    await add(pdf('um.pdf'), pdf('dois.pdf'), pdf('tres.pdf'));
    await button('run').trigger('click');
    await flushPromises();
    await w.findAll('[data-file-id]')[2].get('[data-test="remove"]').trigger('click');
    gate.resolve({ id: 'x', status: 'ok' });
    await flushPromises();
    expect(seen).toEqual(['um.pdf', 'dois.pdf']);
  });

  it('unlocking one file does not run the others again', async () => {
    const run = vi.fn<(i: VkInput) => Promise<VkItemResult>>(async (i) => (i.file?.name === 'trancado.pdf' && !i.password ? { id: i.id, status: 'locked' } : { id: i.id, status: 'ok', name: 'x.pdf', blob: new Blob(['x']) }));
    w = mountIt(fakeConfig({ run }));
    await add(pdf('bom.pdf'), pdf('trancado.pdf'));
    await button('run').trigger('click');
    await flushPromises();
    expect(run).toHaveBeenCalledTimes(2);
    await w.get('[data-status="locked"] input').setValue('1234');
    await w.get('[data-status="locked"] [data-test="unlock"]').trigger('click');
    await flushPromises();
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('a re-run result that is not downloaded yet warns again before leaving', async () => {
    w = mountIt();
    await add(pdf());
    await button('run').trigger('click');
    await flushPromises();
    await button('download-one').trigger('click');
    const leave = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
    expect(leave()).toBe(false);
    await w.findAll('[role="radio"]')[1].trigger('click');
    await button('rerun').trigger('click');
    await flushPromises();
    expect(leave()).toBe(true);
  });

  it('disables the run button when the browser lacks a required capability', async () => {
    vi.stubGlobal('SharedArrayBuffer', undefined);
    w = mountIt(fakeConfig({ capabilities: ['SharedArrayBuffer'] }));
    await add(pdf());
    expect(w.text()).toContain('este navegador não tem SharedArrayBuffer');
    expect(button('run').attributes('disabled')).toBeDefined();
    const run = vi.fn<() => void>();
    await button('run').trigger('click');
    expect(run).not.toHaveBeenCalled();
    expect(rows()[0].attributes('data-status')).toBe('pending');
  });

  it('marks the preview as out of date when the options change', async () => {
    w = mountIt(fakeConfig({ preview: 'image' }));
    await add(pdf());
    await button('run').trigger('click');
    await flushPromises();
    expect(w.get('[data-test="preview"]').attributes('data-stale')).toBeUndefined();
    await w.findAll('[role="radio"]')[1].trigger('click');
    expect(w.get('[data-test="preview"]').attributes('data-stale')).toBe('true');
    expect(w.get('[data-test="preview"]').text()).toContain('desatualizada');
  });

  it('a failed engine download can be retried by pressing run again; a user cancel just closes it', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const { clearEngineCache } = await import('../kit/engines');
    clearEngineCache();
    w = mountIt(fakeConfig({ engine: 'qpdf' }));
    await add(pdf());
    await button('run').trigger('click');
    await flushPromises();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(w.find('[data-test="engine-retry"]').exists()).toBe(true);
    await button('run').trigger('click');
    await flushPromises();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(rows()[0].attributes('data-status')).toBe('pending');
  });

  it('undo after a long hover on the toast still brings the result back (the snapshot lives as long as the toast)', async () => {
    vi.useFakeTimers();
    w = mountIt();
    await add(pdf());
    await button('run').trigger('click');
    await vi.advanceTimersByTimeAsync(10);
    await flushPromises();
    await w.get('[data-test="remove"]').trigger('click');
    const { useToasts } = await import('../kit/toasts');
    const t = useToasts();
    t.setPaused(t.toasts.value[0].id, true);
    await vi.advanceTimersByTimeAsync(30000);
    t.undoLast();
    await flushPromises();
    expect(rows()[0].attributes('data-status')).toBe('done');
    expect(w.find('[data-test="download-one"]').exists()).toBe(true);
  });
});

describe('TemplateArquivos: after a failed run', () => {
  // Fails with the default option and works with the other one.
  const run = async (i: VkInput, o: Record<string, unknown>): Promise<VkItemResult> => (o.nivel === 'leve'
    ? { id: i.id, status: 'error', error: { code: 'opcao' } }
    : { id: i.id, status: 'ok', name: 'bom.pdf', blob: new Blob(['x']) });
  const fail = async () => {
    w = mountIt(fakeConfig({ run, errors: ['opcao', 'quebrado'] }));
    await add(pdf());
    await button('run').trigger('click');
    await flushPromises();
  };

  it('changing an option lets the failed file run again', async () => {
    await fail();
    await w.findAll('[role="radio"]')[1].trigger('click');
    expect(button('rerun').attributes('disabled')).toBeUndefined();
    await button('rerun').trigger('click');
    await flushPromises();
    expect(rows()[0].attributes('data-status')).toBe('done');
  });

  it('a mistake in an option is not reported as an unreadable file', async () => {
    await fail();
    expect(rows()[0].text()).toContain('confira o nível');
    expect(rows()[0].text()).not.toContain('não deu para ler');
    expect(w.get('[data-test="failed"]').text()).toBe('Corrija a opção e rode de novo.');
  });

  it('a mistake in an option is not spoken as an unreadable file either', async () => {
    await fail();
    const spoken = w.get('[data-test="run-status"]').text();
    expect(spoken).toContain('Corrija a opção e rode de novo.');
    expect(spoken).not.toContain('não pôde ser lido');
  });
});
