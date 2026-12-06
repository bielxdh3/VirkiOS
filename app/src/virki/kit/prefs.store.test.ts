// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

vi.mock('./fonts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./fonts')>()),
  loadFont: vi.fn<(id: string) => Promise<void>>(async () => {}),
}));

import { loadFont } from './fonts';
import { usePrefsStore } from './prefs.store';

const html = document.documentElement;

const stubMatchMedia = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

beforeEach(() => {
  localStorage.clear();
  html.removeAttribute('style');
  html.className = '';
  vi.mocked(loadFont).mockClear();
  stubMatchMedia(false);
  setActivePinia(createPinia());
});

describe('prefs store', () => {
  it('starts with the defaults', () => {
    const s = usePrefsStore();
    expect(s.font).toBe('sora');
    expect(s.textSize).toBe('normal');
    expect(s.motion).toBe('completas');
    expect(s.advanced).toBe('rolar');
  });

  it('saves to localStorage vkPrefs and reads it back', () => {
    const s = usePrefsStore();
    s.font = 'lora';
    s.textSize = 'grande';
    s.motion = 'desligadas';
    s.advanced = 'ficar';
    const saved = JSON.parse(localStorage.getItem('vkPrefs') ?? '{}');
    expect(saved).toMatchObject({ font: 'lora', textSize: 'grande', motion: 'desligadas', advanced: 'ficar' });

    setActivePinia(createPinia());
    const again = usePrefsStore();
    expect(again.font).toBe('lora');
    expect(again.textSize).toBe('grande');
    expect(again.motion).toBe('desligadas');
    expect(again.advanced).toBe('ficar');
  });

  it('falls back to the defaults on invalid JSON or invalid values', () => {
    localStorage.setItem('vkPrefs', '{nope');
    expect(usePrefsStore().font).toBe('sora');

    localStorage.setItem('vkPrefs', JSON.stringify({ font: 'xyz', textSize: 'enorme', motion: 3 }));
    setActivePinia(createPinia());
    const s = usePrefsStore();
    expect([s.font, s.textSize, s.motion]).toEqual(['sora', 'normal', 'completas']);
  });

  it('applies variables and classes to <html>', () => {
    const s = usePrefsStore();
    expect(html.style.getPropertyValue('--vk-font')).toContain('Sora');
    expect(html.style.getPropertyValue('--vk-fs')).toBe('14px');

    s.textSize = 'pequeno';
    expect(html.style.getPropertyValue('--vk-fs')).toBe('13px');
    s.textSize = 'grande';
    expect(html.style.getPropertyValue('--vk-fs')).toBe('15.5px');

    s.font = 'sistema';
    expect(html.style.getPropertyValue('--vk-font')).toBe('system-ui');

    s.motion = 'reduzidas';
    expect(html.classList.contains('vk-motion-reduzidas')).toBe(true);
    s.motion = 'desligadas';
    expect(html.classList.contains('vk-motion-reduzidas')).toBe(false);
    expect(html.classList.contains('vk-motion-desligadas')).toBe(true);
    s.motion = 'completas';
    expect(html.className).not.toMatch(/vk-motion/);
  });

  it('loads the chosen font file', () => {
    const s = usePrefsStore();
    s.font = 'rubik';
    expect(loadFont).toHaveBeenCalledWith('rubik');
  });

  it('writes the resolved family and size so index.html can paint before Vue', () => {
    const s = usePrefsStore();
    s.font = 'lora';
    s.textSize = 'grande';
    const saved = JSON.parse(localStorage.getItem('vkPrefs') ?? '{}');
    expect(saved.family).toContain('Lora');
    expect(saved.fs).toBe('15.5px');
  });

  it('maps prefers-reduced-motion to reduzidas when nothing is saved', () => {
    stubMatchMedia(true);
    const s = usePrefsStore();
    expect(s.motion).toBe('reduzidas');
    expect(html.classList.contains('vk-motion-reduzidas')).toBe(true);
  });

  it('a saved motion choice beats prefers-reduced-motion', () => {
    stubMatchMedia(true);
    localStorage.setItem('vkPrefs', JSON.stringify({ motion: 'completas' }));
    expect(usePrefsStore().motion).toBe('completas');
  });

  it('reset() restores the defaults and clears the saved value', () => {
    const s = usePrefsStore();
    s.font = 'lora';
    s.textSize = 'grande';
    s.motion = 'desligadas';
    s.advanced = 'ficar';
    s.reset();
    expect([s.font, s.textSize, s.motion, s.advanced]).toEqual(['sora', 'normal', 'completas', 'rolar']);
    expect(localStorage.getItem('vkPrefs')).toBeNull();
    expect(html.style.getPropertyValue('--vk-fs')).toBe('14px');
    expect(html.className).not.toMatch(/vk-motion/);
  });
});
