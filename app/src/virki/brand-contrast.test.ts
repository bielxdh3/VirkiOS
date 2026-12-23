import { describe, expect, it } from 'vitest';
import css from './tokens.css?raw';
import { lightThemeOverrides } from '@/themes';
import { themes as selectThemes } from '@/ui/c-select/c-select.theme';

const { readFileSync, readdirSync } = globalThis.process.getBuiltinModule('node:fs') as typeof import('node:fs');
const { dirname, resolve } = globalThis.process.getBuiltinModule('node:path') as typeof import('node:path');
const { fileURLToPath } = globalThis.process.getBuiltinModule('node:url') as typeof import('node:url');
const srcRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function luminance(color: string) {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string) {
  const [lighter = 0, darker = 0] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

const lightCss = css.slice(css.indexOf('html:not(.dark) {'));
const token = (name: string) => lightCss.match(new RegExp(`${name}: (#[0-9A-Fa-f]{6});`))?.[1] ?? '';

// Sidebar, card (select option), page and hover (selected option under the pointer).
const surfaces = ['--vk-sidebar', '--vk-surface', '--vk-bg', '--vk-surface-active'];

describe('light brand text contrast', () => {
  it.each(surfaces)('--vk-brand-text meets WCAG AA on %s', (surface) => {
    expect(contrast(token('--vk-brand-text'), token(surface))).toBeGreaterThanOrEqual(4.5);
  });

  it('paints the selected select option with the brand text token', () => {
    expect(selectThemes.light.option.active.textColor).toBe('var(--vk-brand-text)');
  });

  it.each(['primaryColor', 'primaryColorHover', 'primaryColorPressed'] as const)(
    'Naive UI %s is readable as text and under a white label',
    (key) => {
      const color = String(lightThemeOverrides.common?.[key]);

      for (const surface of ['#FFFFFF', ...surfaces.map(token)]) {
        expect(contrast(color, surface), surface).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it('never uses the fill blue as a text colour', () => {
    const offenders = (readdirSync(srcRoot, { recursive: true }) as string[])
      .filter(file => /\.(vue|css|less)$/.test(file))
      .filter(file => /(?<![-\w])color:\s*var\(--vk-brand\)/.test(readFileSync(resolve(srcRoot, file), 'utf8')));

    expect(offenders).toEqual([]);
  });
});
