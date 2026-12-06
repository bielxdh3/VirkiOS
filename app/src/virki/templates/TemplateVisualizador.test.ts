// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import pt from '../../../locales/pt.yml';
import { resetToasts } from '../kit/toasts';
import type { VkViewerMode } from '../kit/define-vk-tool';
import { fakeConfig, fakeMessages } from './fake-tool';
import DropZone from './parts/DropZone.vue';
import { setup } from './parts/test-utils';
import TemplateVisualizador from './TemplateVisualizador.vue';

const render = vi.fn<(n: number, c: HTMLCanvasElement, width: number) => Promise<void>>(async () => {});
vi.mock('./parts/pdf-thumbs', () => ({
  openPdf: vi.fn<() => Promise<unknown>>(async () => ({ numPages: 3, renderPage: (n: number, c: HTMLCanvasElement, width: number) => render(n, c, width), destroy: () => {} })),
}));

const messages = { tools: { ...fakeMessages.tools, fake: { ...fakeMessages.tools.fake, modes: { girar: 'Girar página', busca: 'Buscar' } } } };
const i18n = () => createI18n({ legacy: false, locale: 'pt', messages: { pt: { ...pt, tools: { ...(pt as { tools: object }).tools, ...messages.tools } } } } as never);
const girar = vi.fn<VkViewerMode['run']>();
const busca = vi.fn<VkViewerMode['run']>();
const modes: VkViewerMode[] = [{ id: 'girar', icon: fakeConfig().icon, run: girar }, { id: 'busca', icon: fakeConfig().icon, toggle: true, run: busca }];
let w: ReturnType<typeof mountIt>;

function mountIt() {
  return mount(TemplateVisualizador, { props: { config: fakeConfig({ template: 'visualizador', viewer: { modes } }) }, attachTo: document.body, global: { plugins: [i18n()] } });
}
async function load() {
  w.findComponent(DropZone).vm.$emit('files', [new File(['x'], 'doc.pdf', { type: 'application/pdf' })]);
  await flushPromises();
}

beforeEach(() => {
  setup();
  resetToasts();
  render.mockClear();
  girar.mockClear();
  busca.mockClear();
  vi.stubGlobal('IntersectionObserver', undefined);
});
afterEach(() => {
  w?.unmount();
  vi.unstubAllGlobals();
});

describe('TemplateVisualizador', () => {
  it('shows one page per PDF page and the toolbar with the modes of the tool', async () => {
    w = mountIt();
    await load();
    expect(w.findAll('[data-viewer-page]')).toHaveLength(3);
    expect(w.findAll('[data-mode]').map((b) => b.attributes('data-mode'))).toEqual(['girar', 'busca']);
    expect(w.get('[data-mode="girar"]').attributes('aria-label')).toBe('Girar página');
  });

  it('a toolbar button calls the mode of the tool with the file and the document state', async () => {
    w = mountIt();
    await load();
    await w.get('[data-mode="girar"]').trigger('click');
    expect(girar).toHaveBeenCalledTimes(1);
    const state = girar.mock.calls[0][0];
    expect(state.file.name).toBe('doc.pdf');
    expect(state.pageCount).toBe(3);
    expect(state.zoom).toBe(1);
  });

  it('a toggle mode shows its pressed state and alternates', async () => {
    w = mountIt();
    await load();
    expect(w.get('[data-mode="busca"]').attributes('aria-pressed')).toBe('false');
    await w.get('[data-mode="busca"]').trigger('click');
    expect(w.get('[data-mode="busca"]').attributes('aria-pressed')).toBe('true');
    expect(busca.mock.calls[0][0].active).toBe(true);
    await w.get('[data-mode="busca"]').trigger('click');
    expect(busca.mock.calls[1][0].active).toBe(false);
  });

  it('zoom buttons redraw the pages wider', async () => {
    w = mountIt();
    await load();
    const first = render.mock.calls[0][2];
    render.mockClear();
    await w.get('[data-test="zoom-in"]').trigger('click');
    await flushPromises();
    expect(render.mock.calls[0][2]).toBeGreaterThan(first);
  });

  it('a mode that fails is explained and does not break the viewer', async () => {
    girar.mockRejectedValueOnce(new Error('boom'));
    w = mountIt();
    await load();
    await w.get('[data-mode="girar"]').trigger('click');
    await flushPromises();
    expect(w.text()).toContain('O que aconteceu');
    expect(w.findAll('[data-viewer-page]')).toHaveLength(3);
  });

  it('at 100% the page fits the width of the stage (nothing cut on a phone)', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    w = mountIt();
    await load();
    expect(render.mock.calls[0][2]).toBe(300);
    vi.restoreAllMocks();
  });

  it('a toggle that fails goes back to not pressed', async () => {
    busca.mockRejectedValueOnce(new Error('boom'));
    w = mountIt();
    await load();
    await w.get('[data-mode="busca"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-mode="busca"]').attributes('aria-pressed')).toBe('false');
  });

  it('a PDF that needs a password says so', async () => {
    const { openPdf } = await import('./parts/pdf-thumbs');
    vi.mocked(openPdf).mockRejectedValueOnce(Object.assign(new Error('No password given'), { name: 'PasswordException' }));
    w = mountIt();
    await load();
    expect(w.text()).toContain('trancou');
  });
});
