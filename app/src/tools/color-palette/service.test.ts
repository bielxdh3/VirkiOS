import { describe, expect, it } from 'vitest';
import { at, px } from '../_image-kit/test-helpers';
import { extractPalette, formatColor, paletteText, swatchStrip } from './service';

// Left half red, right half blue, one row of 8 pixels with an opaque green one at the end replaced by transparent.
const twoColors = () => px(4, 1, [255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255]);

describe('extractPalette', () => {
  it('finds the two colours and their shares', () => {
    const palette = extractPalette(twoColors(), 2);
    expect([...palette.map((p) => p.color)].sort((a, b) => a[0] - b[0])).toEqual([[0, 0, 255], [255, 0, 0]]);
    expect(palette.map((p) => p.share)).toEqual([0.5, 0.5]);
  });

  it('returns fewer colours when the picture has fewer', () => {
    expect(extractPalette(twoColors(), 8)).toHaveLength(2);
  });

  it('orders by share and ignores see-through pixels', () => {
    const src = px(4, 1, [10, 10, 10, 255, 10, 10, 10, 255, 10, 10, 10, 255, 250, 0, 0, 255]);
    const palette = extractPalette(src, 2);
    expect(palette[0].color).toEqual([10, 10, 10]);
    expect(palette[0].share).toBe(0.75);
    expect(extractPalette(px(1, 1, [1, 2, 3, 0]), 3)).toEqual([]);
  });

  it('averages a box of similar colours', () => {
    const src = px(2, 1, [100, 100, 100, 255, 110, 110, 110, 255]);
    expect(extractPalette(src, 1)[0].color).toEqual([105, 105, 105]);
  });
});

describe('formatting', () => {
  it('hex, rgb and hsl', () => {
    expect(formatColor([255, 128, 0], 'hex')).toBe('#ff8000');
    expect(formatColor([255, 128, 0], 'rgb')).toBe('rgb(255, 128, 0)');
    expect(formatColor([255, 0, 0], 'hsl')).toBe('hsl(0, 100%, 50%)');
  });

  it('one line per colour with its share', () => {
    expect(paletteText([{ color: [255, 0, 0], share: 0.6 }, { color: [0, 0, 255], share: 0.4 }], 'hex')).toBe('#ff0000  60%\n#0000ff  40%');
  });

  it('the strip has one square per colour', () => {
    const strip = swatchStrip([{ color: [1, 2, 3], share: 0.5 }, { color: [4, 5, 6], share: 0.5 }], 4);
    expect([strip.width, strip.height]).toEqual([8, 4]);
    expect(at(strip, 0, 0)).toEqual([1, 2, 3, 255]);
    expect(at(strip, 7, 3)).toEqual([4, 5, 6, 255]);
  });
});
