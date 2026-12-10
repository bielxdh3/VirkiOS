import { describe, expect, it } from 'vitest';
import { at, px, solid } from '../_image-kit/test-helpers';
import { composeImages } from './service';
import type { ComposeOptions } from './service';

const base: ComposeOptions = { position: 'top-left', x: 50, y: 50, scale: 50, opacity: 100, blendMode: 'over' };
const bg = () => solid(20, 20, [0, 0, 255, 255]);
const red = () => solid(4, 4, [255, 0, 0, 255]);

describe('composeImages', () => {
  it('scales the overlay to a share of the width and puts it in the corner', () => {
    const out = composeImages(bg(), red(), base);
    expect(at(out, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(out, 9, 9)).toEqual([255, 0, 0, 255]);
    expect(at(out, 10, 10)).toEqual([0, 0, 255, 255]);
  });

  it('bottom-right and centre', () => {
    expect(at(composeImages(bg(), red(), { ...base, position: 'bottom-right' }), 19, 19)[0]).toBe(255);
    expect(at(composeImages(bg(), red(), { ...base, position: 'bottom-right' }), 0, 0)[0]).toBe(0);
    expect(at(composeImages(bg(), red(), { ...base, position: 'center', scale: 20 }), 10, 10)[0]).toBe(255);
  });

  it('opacity mixes the overlay with what is below', () => {
    const out = composeImages(bg(), red(), { ...base, opacity: 50 });
    expect(at(out, 0, 0)).toEqual([128, 0, 128, 255]);
  });

  it('keeps the base where the overlay is see-through', () => {
    const out = composeImages(bg(), px(1, 1, [255, 0, 0, 0]), base);
    expect(at(out, 0, 0)).toEqual([0, 0, 255, 255]);
  });

  it('blend modes: multiply, screen, difference, darken, lighten', () => {
    const grey = solid(20, 20, [100, 100, 100, 255]);
    const light = solid(4, 4, [200, 200, 200, 255]);
    expect(at(composeImages(grey, light, { ...base, blendMode: 'multiply' }), 0, 0)[0]).toBe(78);
    expect(at(composeImages(grey, light, { ...base, blendMode: 'screen' }), 0, 0)[0]).toBe(222);
    expect(at(composeImages(grey, light, { ...base, blendMode: 'difference' }), 0, 0)[0]).toBe(100);
    expect(at(composeImages(grey, light, { ...base, blendMode: 'darken' }), 0, 0)[0]).toBe(100);
    expect(at(composeImages(grey, light, { ...base, blendMode: 'lighten' }), 0, 0)[0]).toBe(200);
  });

  it('a see-through base takes the overlay as it is', () => {
    const out = composeImages(solid(4, 4, [0, 0, 0, 0]), solid(1, 1, [10, 20, 30, 255]), { ...base, scale: 100 });
    expect(at(out, 2, 2)).toEqual([10, 20, 30, 255]);
  });
});
