// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createI18n } from 'vue-i18n';
import pt from '../../../locales/pt.yml';
import VkToasts from './VkToasts.vue';
import css from './VkToasts.vue?raw';
import { resetToasts, useToasts } from './toasts';

const mountIt = () => mount(VkToasts, { attachTo: document.body, global: { plugins: [createI18n({ legacy: false, locale: 'pt', messages: { pt } } as never)] } });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', () => 0);
  resetToasts();
});
afterEach(() => {
  resetToasts();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('VkToasts', () => {
  it('renders newest first with a polite live region and undoes through the button', async () => {
    const w = mountIt();
    const { undoToast } = useToasts();
    const a = vi.fn<() => void>();
    undoToast({ label: 'um', onUndo: a });
    undoToast({ label: 'dois', onUndo: vi.fn<() => void>() });
    await nextTick();
    expect(w.find('[aria-live="polite"]').exists()).toBe(true);
    const texts = w.findAll('.vk-toast-text').map((x) => x.text());
    expect(texts).toEqual(['dois', 'um']);
    expect(w.findAll('.vk-toast-btn')[1].text()).toBe('Desfazer');
    await w.findAll('.vk-toast-btn')[1].trigger('click');
    expect(a).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(400);
    await nextTick();
    expect(w.findAll('.vk-toast')).toHaveLength(1);
    w.unmount();
  });

  it('Ctrl+Z undoes the newest, but not while typing in a field', async () => {
    const w = mountIt();
    const fn = vi.fn<() => void>();
    useToasts().undoToast({ label: 'x', onUndo: fn });
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    expect(fn).not.toHaveBeenCalled();
    const ev = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(ev);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(ev.defaultPrevented).toBe(true);
    w.unmount();
  });

  it('hover pauses the countdown and notices get a close button', async () => {
    const w = mountIt();
    const { undoToast, notice } = useToasts();
    undoToast({ label: 'x', onUndo: vi.fn<() => void>() });
    await nextTick();
    await w.get('.vk-toast').trigger('mouseenter');
    vi.advanceTimersByTime(20000);
    await nextTick();
    expect(w.findAll('.vk-toast')).toHaveLength(1);
    notice({ text: 'cuidado', tone: 'warn' });
    await nextTick();
    expect(w.get('.vk-toast-close').attributes('aria-label')).toBe('Fechar aviso');
    w.unmount();
  });

  it('Meta+Z undoes, Shift+Z and Alt+Z do not, and the key code works on other layouts', () => {
    const w = mountIt();
    const fn = vi.fn<() => void>();
    useToasts().undoToast({ label: 'x', onUndo: fn });
    const press = (init: KeyboardEventInit) => document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
    press({ key: 'z', ctrlKey: true, shiftKey: true });
    press({ key: 'z', ctrlKey: true, altKey: true });
    press({ key: 'z' });
    expect(fn).not.toHaveBeenCalled();
    press({ key: 'я', code: 'KeyZ', metaKey: true });
    expect(fn).toHaveBeenCalledTimes(1);
    w.unmount();
  });

  it('does not undo on Ctrl+Y of a QWERTZ keyboard (code KeyZ, key y)', () => {
    const w = mountIt();
    const fn = vi.fn<() => void>();
    useToasts().undoToast({ label: 'x', onUndo: fn });
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', code: 'KeyZ', ctrlKey: true, bubbles: true, cancelable: true }));
    expect(fn).not.toHaveBeenCalled();
    w.unmount();
  });

  it('hover and focus pause separately: leaving the mouse does not resume while focused', async () => {
    const w = mountIt();
    const { undoToast, toasts } = useToasts();
    undoToast({ label: 'x', onUndo: vi.fn<() => void>() });
    await nextTick();
    const el = w.get('.vk-toast');
    await el.trigger('focusin');
    await el.trigger('mouseenter');
    await el.trigger('mouseleave');
    vi.advanceTimersByTime(20000);
    expect(toasts.value).toHaveLength(1);
    await el.trigger('focusout');
    vi.advanceTimersByTime(6000);
    expect(toasts.value).toHaveLength(0);
    w.unmount();
  });

  it('keeps buttons at 44 px on phones and sits at the layout offset', () => {
    const phone = css.slice(css.indexOf('@media (max-width: 640px)'));
    expect(phone).toContain('height: 44px');
    expect(phone).toContain('min-width: 44px');
    expect(phone).toContain('left: 12px');
    expect(css).toContain('left: var(--vk-toast-left, 264px)');
    expect(css).toContain('max-width: calc(100vw - var(--vk-toast-left, 264px) - 16px)');
  });
});
