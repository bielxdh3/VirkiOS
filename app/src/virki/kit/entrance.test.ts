// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { ref } from 'vue';
import { useEntrance } from './entrance';
import { usePrefsStore } from './prefs.store';

let root: HTMLElement;
const blocks = () => [...root.querySelectorAll<HTMLElement>('.vk-a')];

beforeEach(() => {
  vi.useFakeTimers();
  // Animation frames never come (hidden tab, embedded pane): nothing may wait for them.
  vi.stubGlobal('requestAnimationFrame', () => 0);
  localStorage.clear();
  document.documentElement.className = '';
  setActivePinia(createPinia());
  root = document.createElement('div');
  root.innerHTML = '<div class="vk-a"></div><div class="vk-a"></div><div class="vk-a"></div>';
  document.body.appendChild(root);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  root.remove();
});

describe('useEntrance', () => {
  it('starts the soft entrance with a delay per block, in order', () => {
    const { start } = useEntrance(ref(root));
    start();
    expect(root.classList.contains('vk-go-soft')).toBe(true);
    expect(blocks().map((b) => b.style.getPropertyValue('--i'))).toEqual(['0', '1', '2']);
  });

  it('after 2 s the final class is applied by a timer, so every block is visible even with no frames', () => {
    const { start } = useEntrance(ref(root));
    start();
    vi.advanceTimersByTime(1999);
    expect(root.classList.contains('vk-go-done')).toBe(false);
    vi.advanceTimersByTime(2);
    expect(root.classList.contains('vk-go-done')).toBe(true);
    expect(root.classList.contains('vk-go-soft')).toBe(false);
  });

  it.each(['reduzidas', 'desligadas'] as const)('does nothing with motion "%s"', (motion) => {
    usePrefsStore().motion = motion;
    const { start } = useEntrance(ref(root));
    start();
    expect(root.classList.contains('vk-go-soft')).toBe(false);
    expect(root.classList.contains('vk-go-done')).toBe(false);
  });

  it('can be played again', () => {
    const { start } = useEntrance(ref(root));
    start();
    vi.advanceTimersByTime(2100);
    start();
    expect(root.classList.contains('vk-go-soft')).toBe(true);
    expect(root.classList.contains('vk-go-done')).toBe(false);
    vi.advanceTimersByTime(2100);
    expect(root.classList.contains('vk-go-done')).toBe(true);
  });

  it('the CSS never leaves a block invisible once the final class is on', async () => {
    const css = (await import('../tokens.css?raw')).default;
    expect(css).toMatch(/\.vk-go-done \.vk-a[^{]*\{[^}]*animation: none !important/);
    expect(css).toContain('.vk-go-soft .vk-a');
  });
});
