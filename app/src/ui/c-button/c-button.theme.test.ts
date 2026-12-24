import { describe, expect, test } from 'vitest';
import { themes } from './c-button.theme';

function relativeLuminance(color: string) {
  const toLinear = (value: number) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };

  return (
    0.2126 * toLinear(parseInt(color.slice(1, 3), 16)) +
    0.7152 * toLinear(parseInt(color.slice(3, 5), 16)) +
    0.0722 * toLinear(parseInt(color.slice(5, 7), 16))
  );
}

function contrastRatio(foreground: string, background: string) {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

const lightPrimary = themes.light.basic.primary;

describe('light primary button contrast', () => {
  test.each([
    ['default', lightPrimary.textColor, lightPrimary.backgroundColor],
    ['hover', lightPrimary.hover.textColor, lightPrimary.hover.backgroundColor],
    ['pressed', lightPrimary.pressed.textColor, lightPrimary.pressed.backgroundColor],
  ])('%s text meets WCAG AA contrast', (_state, foreground, background) => {
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });
});

// Paints an rgba() overlay (or 'transparent') over an opaque hex surface.
function composite(overlay: string, surface: string) {
  const [red = 0, green = 0, blue = 0, alpha = 0] = overlay.match(/[\d.]+/g)?.map(Number) ?? [];
  const channels = [red, green, blue].map((channel, index) => {
    const base = parseInt(surface.slice(1 + index * 2, 3 + index * 2), 16);
    return Math.round(channel * alpha + base * (1 - alpha));
  });
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

describe('light text primary button contrast', () => {
  const { textColor, backgroundColor, hover, pressed } = themes.light.text.primary;
  const states = [
    ['default', textColor, backgroundColor],
    ['hover', hover.textColor, hover.backgroundColor],
    ['pressed', pressed.textColor, pressed.backgroundColor],
  ] as const;
  // White (sidebar, cards) and the light --vk-surface, --vk-bg and --vk-surface-active tokens.
  const surfaces = ['#FFFFFF', '#F8FAFC', '#F1F5F9', '#E8EDF4'];

  test.each(states)('%s label meets WCAG AA on every light surface', (_state, foreground, overlay) => {
    for (const surface of surfaces) {
      expect(contrastRatio(foreground, composite(overlay, surface)), surface).toBeGreaterThanOrEqual(4.5);
    }
  });
});
