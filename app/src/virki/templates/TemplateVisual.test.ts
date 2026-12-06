// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import pt from '../../../locales/pt.yml';
import type { VkInput } from '../kit/define-vk-tool';
import type { VkItemResult } from '../kit/job-runner';
import { resetToasts } from '../kit/toasts';
import { fakeConfig, fakeMessages } from './fake-tool';
import cropSource from './parts/CropBox.vue?raw';
import DropZone from './parts/DropZone.vue';
import { setup } from './parts/test-utils';
import TemplateVisual from './TemplateVisual.vue';

const i18n = () => createI18n({ legacy: false, locale: 'pt', messages: { pt: { ...pt, tools: { ...(pt as { tools: object }).tools, ...fakeMessages.tools } } } } as never);
const run = vi.fn<(i: VkInput) => Promise<VkItemResult>>(async (i) => ({ id: i.id, status: 'ok', name: 'foto-cortada.png', blob: new Blob(['x']) }));
let w: ReturnType<typeof mountIt>;

function mountIt(extra = {}) {
  return mount(TemplateVisual, { props: { config: fakeConfig({ template: 'visual', run, visual: { crop: true }, ...extra }) }, attachTo: document.body, global: { plugins: [i18n()] } });
}
async function load() {
  w.findComponent(DropZone).vm.$emit('files', [new File([new Uint8Array(10)], 'foto.png', { type: 'image/png' })]);
  await flushPromises();
}
const crop = () => w.get('[data-test="crop"]');
const val = () => JSON.parse(crop().attributes('data-rect') ?? '{}') as { x: number; y: number; w: number; h: number };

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

describe('TemplateVisual', () => {
  it('shows the big preview with the crop box after loading an image', async () => {
    w = mountIt();
    await load();
    expect(w.find('[data-test="before"] img').exists()).toBe(true);
    expect(val()).toEqual({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  });

  it('arrow keys move the crop box and Shift+arrows resize it, always inside the image', async () => {
    w = mountIt();
    await load();
    await crop().trigger('keydown', { key: 'ArrowRight' });
    expect(val().x).toBeCloseTo(0.11);
    await crop().trigger('keydown', { key: 'ArrowRight', shiftKey: true });
    expect(val().w).toBeCloseTo(0.81);
    for (let i = 0; i < 40; i++) {
      await crop().trigger('keydown', { key: 'ArrowLeft', ctrlKey: false });
    }
    expect(val().x).toBe(0);
    await crop().trigger('keydown', { key: 'ArrowLeft', shiftKey: true });
    expect(val().w).toBeCloseTo(0.8, 1);
    expect(crop().attributes('aria-label')).toContain('%');
  });

  it('several key presses in the same tick all count', async () => {
    w = mountIt();
    await load();
    const el = crop().element;
    for (let i = 0; i < 3; i++) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    }
    await flushPromises();
    expect(val().x).toBeCloseTo(0.13);
  });

  it('sends the crop rectangle to the tool and then offers before/after', async () => {
    w = mountIt();
    await load();
    await crop().trigger('keydown', { key: 'ArrowDown' });
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    expect(run.mock.calls[0][0].crop?.y).toBeCloseTo(0.11);
    expect(w.find('[data-test="after"] img').exists()).toBe(true);
    await w.findAll('[data-test="compare"] [role="radio"]')[0].trigger('click');
    expect(w.find('[data-test="before"]').exists()).toBe(true);
  });

  it('moving the crop after the result makes it out of date', async () => {
    w = mountIt();
    await load();
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    await w.findAll('[data-test="compare"] [role="radio"]')[0].trigger('click');
    await crop().trigger('keydown', { key: 'ArrowRight' });
    expect(w.find('[data-test="rerun"]').exists()).toBe(true);
  });

  it('a tool without crop shows no crop box', async () => {
    w = mountIt({ visual: {} });
    await load();
    expect(w.find('[data-test="crop"]').exists()).toBe(false);
  });

  it('an image that cannot be read is explained', async () => {
    w = mountIt();
    await load();
    await w.get('[data-test="before"] img').trigger('error');
    expect(w.text()).toContain('O que aconteceu');
  });

  it('the crop box has handles with a 44px hit area and the dim is clipped to the picture', async () => {
    expect(cropSource).toContain('inset: -15px');
    expect(cropSource).toMatch(/.vk-dim {[^}]*overflow: hidden/);
    w = mountIt();
    await load();
    expect(w.find('.vk-dim').exists()).toBe(true);
  });
});
