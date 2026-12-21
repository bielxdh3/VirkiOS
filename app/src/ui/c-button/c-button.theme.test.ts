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
