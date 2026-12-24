import { describe, expect, it } from 'vitest';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs') as typeof import('node:fs');
const { dirname, resolve } = globalThis.process.getBuiltinModule('node:path') as typeof import('node:path');
const { fileURLToPath } = globalThis.process.getBuiltinModule('node:url') as typeof import('node:url');
const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const source = (path: string) => readFileSync(resolve(appRoot, path), 'utf8');

describe('shared legacy tool presentation', () => {
  it('gives inherited tool pages the own-screen icon tile and heading scale', () => {
    const layout = source('src/layouts/tool.layout.vue');

    expect(layout).toContain('class="tool-icon-tile"');
    expect(layout).toContain('.tool-icon-tile');
    expect(layout).toContain('width: 52px');
    expect(layout).toContain('height: 52px');
    expect(layout).toContain('font-family: var(--vk-font)');
    expect(layout).toContain('font-size: 24px');
  });

  it('animates route, search, favorite, recent, and category changes with shared classes', () => {
    const app = source('src/App.vue');
    const home = source('src/virki/HomeConsole.vue');
    const sidebar = source('src/virki/VirkiSidebar.vue');

    // Enter-only: the next page mounts with the route, never after a leave animation.
    expect(app).not.toContain('<Transition');
    expect(app).toContain(':key="viewRoute.path"');
    expect(home.match(/<TransitionGroup[^>]*name="vk-list"/g)?.length).toBeGreaterThanOrEqual(3);
    expect(sidebar).toContain('<Transition name="vk-fade"');
  });

  it('uses consistent rounded, token-backed shared controls', () => {
    const button = source('src/ui/c-button/c-button.vue');
    const buttonTheme = source('src/ui/c-button/c-button.theme.ts');
    const card = source('src/ui/c-card/c-card.vue');
    const input = source('src/ui/c-input-text/c-input-text.vue');
    const select = source('src/ui/c-select/c-select.vue');
    const selectTheme = source('src/ui/c-select/c-select.theme.ts');
    const copyField = source('src/components/TextareaCopyable.vue');

    expect(buttonTheme).toContain("height: '44px'");
    expect(button).toContain('border-radius: 10px');
    expect(button).toContain('font-family: var(--vk-font)');
    expect(card).toContain('background-color: var(--vk-surface)');
    expect(card).toContain('border-radius: 14px');
    expect(card).toContain('padding: 24px');
    expect(input).toContain('min-height: 42px');
    expect(input).toContain('border-radius: 10px');
    expect(input).toContain('font-family: var(--vk-font)');
    expect(selectTheme).toContain("height: '42px'");
    expect(select).toContain('border-radius: 10px');
    expect(copyField).toContain('height - 48 /* card vertical padding */');
  });

  it('styles Naive radios and color picker controls with the shared palette', () => {
    const tokens = source('src/virki/tokens.css');

    expect(tokens).toContain('--n-box-shadow: inset 0 0 0 1px var(--vk-control-border) !important;');
    expect(tokens).toContain('--n-box-shadow-active: inset 0 0 0 1px var(--vk-brand) !important;');
    expect(tokens).toContain('--n-box-shadow-hover: inset 0 0 0 1px var(--vk-brand) !important;');
    expect(tokens).toContain('--n-box-shadow-disabled: inset 0 0 0 1px var(--vk-control-border) !important;');
    expect(tokens).toContain('--n-dot-color-active: var(--vk-brand) !important;');
    expect(tokens).toContain('--n-dot-color-disabled: var(--vk-text-2) !important;');
    expect(tokens).toContain('.n-color-picker');
    expect(tokens).toContain('.n-color-picker__fill');
    expect(tokens).toContain('font-family: var(--vk-font)');
  });

  it('preserves Naive UI’s solid radio focus ring', () => {
    const tokens = source('src/virki/tokens.css');
    const radioFocusRule = tokens.match(/([^{}]*\.n-radio:focus-within[^{}]*\.n-radio__dot[^{}]*)\{([^{}]*)\}/)?.[2] ?? '';

    expect(radioFocusRule).toContain('box-shadow: var(--n-box-shadow-focus) !important;');
  });

  it('keeps the shared focus halo on checkboxes', () => {
    const tokens = source('src/virki/tokens.css');
    const checkboxFocusRule = tokens.match(/([^{}]*\.n-checkbox:focus-within[^{}]*\.n-checkbox-box[^{}]*)\{([^{}]*)\}/)?.[2] ?? '';

    expect(checkboxFocusRule).toContain('box-shadow: 0 0 0 3px color-mix(in srgb, var(--vk-brand) 24%, transparent) !important;');
  });

  it('never interpolates button colors, so the label stays readable on press and release', () => {
    const button = source('src/ui/c-button/c-button.vue');
    const transition = button.match(/transition:([^;]*);/)?.[1];

    expect(transition).toContain('transform');
    expect(transition).not.toMatch(/color|all/);
  });

  it('uses the shared short motion tokens for common interactions', () => {
    const button = source('src/ui/c-button/c-button.vue');
    const select = source('src/ui/c-select/c-select.vue');
    const toasts = source('src/virki/kit/VkToasts.vue');

    expect(button).toContain('var(--vk-motion-fast)');
    expect(select).toContain('var(--vk-motion-standard)');
    expect(toasts).toContain('var(--vk-motion-enter)');
    expect(toasts).toContain('var(--vk-motion-leave)');
  });
});
