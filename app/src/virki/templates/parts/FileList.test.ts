// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { resetToasts, useToasts } from '../../kit/toasts';
import FileList from './FileList.vue';
import type { VkFileItem } from './types';
import { i18nPlugin, setup } from './test-utils';

const item = (n: number, extra: Partial<VkFileItem> = {}): VkFileItem => ({ id: `f${n}`, seq: n, name: `arquivo-${n}.pdf`, size: 1024 * 1024 * n, status: 'pending', ...extra });

// A parent that keeps the list, like a real tool screen does.
async function mountList(initial: VkFileItem[]) {
  const state = { items: initial };
  const w = mount(FileList, {
    props: { items: state.items, 'onUpdate:items': (v: VkFileItem[]) => { state.items = v; void w.setProps({ items: v }); } },
    attachTo: document.body,
    global: { plugins: [i18nPlugin()] },
  });
  await nextTick();
  return { w, state };
}

const names = (w: { findAll: (s: string) => { map: <T>(f: (x: { attributes: (k: string) => string | undefined }) => T) => T[] } }) => w.findAll('[data-file-id]').map((r) => r.attributes('data-file-id'));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', () => 0);
  setup();
  resetToasts();
});
afterEach(() => {
  resetToasts();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('FileList', () => {
  it('removes two files at once and undoing in swapped order restores the original order', async () => {
    const { w, state } = await mountList([item(1), item(2), item(3), item(4)]);
    await w.get('[data-file-id="f2"] [data-test="remove"]').trigger('click');
    await w.get('[data-file-id="f3"] [data-test="remove"]').trigger('click');
    expect(state.items.map((i) => i.id)).toEqual(['f1', 'f4']);
    expect(names(w)).toEqual(['f1', 'f4']);
    const { toasts, undoById } = useToasts();
    expect(toasts.value.map((t) => t.label)).toEqual(['arquivo-3.pdf removido', 'arquivo-2.pdf removido']);
    // undo f2 first? no: swap the order, undo the older toast (f2) before the newer (f3)
    undoById(toasts.value[1].id);
    await nextTick();
    expect(state.items.map((i) => i.id)).toEqual(['f1', 'f2', 'f4']);
    undoById(toasts.value.find((t) => t.label.includes('arquivo-3') && !t.leaving)!.id);
    await nextTick();
    expect(state.items.map((i) => i.id)).toEqual(['f1', 'f2', 'f3', 'f4']);
    w.unmount();
  });

  it('keeps the locked tag whole: only the file name is truncated, never the tag', async () => {
    const { w } = await mountList([item(1, { status: 'locked', name: 'um-nome-de-arquivo-bem-comprido-mesmo.pdf' })]);
    const truncated = w.get('[data-file-id="f1"] .vk-file-label');
    expect(truncated.text()).toBe('um-nome-de-arquivo-bem-comprido-mesmo.pdf');
    expect(truncated.attributes('title')).toBe('um-nome-de-arquivo-bem-comprido-mesmo.pdf');
    expect(truncated.find('.vk-file-tag').exists()).toBe(false);
    expect(w.get('[data-file-id="f1"] .vk-file-tag').text()).not.toBe('');
    w.unmount();
  });

  it('the password field itself (not a wrapper) is named and linked to the explanation', async () => {
    const { w } = await mountList([item(1, { status: 'locked' })]);
    const input = w.get('[data-file-id="f1"] input[type="password"]');
    expect(input.attributes('aria-label')).toContain('arquivo-1.pdf');
    const why = w.get('[data-file-id="f1"] .vk-file-whybox');
    expect(why.attributes('id')).toBeTruthy();
    expect(input.attributes('aria-describedby')).toBe(why.attributes('id'));
    w.unmount();
  });

  it('a running item has no remove button', async () => {
    const { w } = await mountList([item(1, { status: 'running', progress: 0.3 }), item(2)]);
    expect(w.find('[data-file-id="f1"] [data-test="remove"]').exists()).toBe(false);
    expect(w.find('[data-file-id="f2"] [data-test="remove"]').exists()).toBe(true);
    expect(w.get('[data-file-id="f1"] [role="progressbar"]').attributes('aria-valuenow')).toBe('30');
    w.unmount();
  });

  it('leaves a ghost slot for a moment and reports it, all on timers (rAF stopped)', async () => {
    const { w } = await mountList([item(1), item(2)]);
    await w.get('[data-file-id="f1"] [data-test="remove"]').trigger('click');
    expect(w.findAll('.vk-ghost')).toHaveLength(1);
    expect(w.emitted('ghosts')?.at(-1)).toEqual([1]);
    vi.advanceTimersByTime(1100);
    await nextTick();
    expect(w.findAll('.vk-ghost')).toHaveLength(0);
    expect(w.emitted('ghosts')?.at(-1)).toEqual([0]);
    w.unmount();
  });

  it('draws the particle effect for a removed row in full motion only', async () => {
    const { w } = await mountList([item(1)]);
    const row = w.get('[data-file-id="f1"]').element as HTMLElement;
    row.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 48, right: 200, bottom: 48, x: 0, y: 0, toJSON() {} });
    const ctx = { roundRect() {}, rect() {}, fill() {}, stroke() {}, fillText() {}, beginPath() {}, fillRect() {}, clearRect() {}, scale() {}, getImageData: (_a: number, _b: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ctx) as never);
    await w.get('[data-test="remove"]').trigger('click');
    expect(document.querySelector('canvas[data-vk-particles]')).not.toBeNull();
    vi.advanceTimersByTime(3100);
    expect(document.querySelector('canvas')).toBeNull();
    w.unmount();
    vi.restoreAllMocks();
  });

  it('shows the why-box for same, error and locked files and emits unlock with the typed password', async () => {
    const { w } = await mountList([item(1, { status: 'same' }), item(2, { status: 'error', why: { what: 'quebrou', todo: 'baixe de novo', details: 'xref' } }), item(3, { status: 'locked', wrongPassword: true })]);
    expect(w.findAll('.vk-why')).toHaveLength(3);
    expect(w.get('[data-file-id="f2"]').text()).toContain('quebrou');
    expect(w.get('[data-file-id="f3"]').text()).toContain('senha incorreta');
    expect(w.get('[data-file-id="f3"] .vk-why').attributes('role')).toBe('alert');
    await w.get('[data-file-id="f3"] input').setValue('1234');
    await w.get('[data-file-id="f3"] [data-test="unlock"]').trigger('click');
    expect(w.emitted('unlock')?.[0]).toEqual([{ id: 'f3', password: '1234' }]);
    w.unmount();
  });

  it('shows size before and after with the saved percentage', async () => {
    const { w } = await mountList([item(2, { status: 'done', sizeAfter: 1024 * 1024 / 2 })]);
    const text = w.get('.vk-file-size').text();
    expect(text).toContain('2 MB');
    expect(text).toContain('−75%');
    w.unmount();
  });

  it('removing a row again right after undoing it does not report it as forgotten while its new toast is alive', async () => {
    const { w } = await mountList([item(1), item(2)]);
    await w.get('[data-file-id="f1"] [data-test="remove"]').trigger('click');
    useToasts().undoLast();
    await nextTick();
    await w.get('[data-file-id="f1"] [data-test="remove"]').trigger('click');
    vi.advanceTimersByTime(400);
    expect(w.emitted('forgotten')).toBeUndefined();
    w.unmount();
  });
});

describe('FileList sizes', () => {
  it('shows a bigger result as growth, and no percentage when the size did not change', async () => {
    const { w } = await mountList([item(1, { status: 'done', sizeAfter: 2 * 1024 * 1024 }), item(2, { status: 'done', sizeAfter: 2 * 1024 * 1024 })]);
    expect(w.get('[data-file-id="f1"]').text()).toContain('+100%');
    expect(w.get('[data-file-id="f1"]').text()).not.toContain('−');
    expect(w.get('[data-file-id="f2"]').text()).not.toContain('%');
  });
});
