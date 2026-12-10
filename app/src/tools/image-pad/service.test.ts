import { describe, expect, it } from 'vitest';
import { at, solid } from '../_image-kit/test-helpers';
import { canvasSize, padImage } from './service';
import type { PadOptions } from './service';

const base: PadOptions = { mode: 'ratio', ratioW: 1, ratioH: 1, width: 100, height: 100, margin: 10, background: 'color', color: '#ff0000' };
const green = (w: number, h: number) => solid(w, h, [0, 255, 0, 255]);

describe('canvasSize', () => {
  it('ratio: grows the short side, never shrinks the picture', () => {
    expect(canvasSize(200, 100, base)).toMatchObject({ canvasW: 200, canvasH: 200 });
    expect(canvasSize(100, 200, base)).toMatchObject({ canvasW: 200, canvasH: 200 });
    expect(canvasSize(100, 100, { ...base, ratioW: 16, ratioH: 9 })).toMatchObject({ canvasW: 178, canvasH: 100 });
    expect(canvasSize(100, 100, { ...base, ratioW: 9, ratioH: 16 })).toMatchObject({ canvasW: 100, canvasH: 178 });
  });

  it('a picture that already has the ratio gets no room', () => {
    expect(canvasSize(160, 90, { ...base, ratioW: 16, ratioH: 9 })).toMatchObject({ canvasW: 160, canvasH: 90, imageW: 160 });
  });

  it('size: scales the picture down to fit, never up', () => {
    expect(canvasSize(400, 200, { ...base, mode: 'size', width: 100, height: 100 })).toEqual({ canvasW: 100, canvasH: 100, imageW: 100, imageH: 50 });
    expect(canvasSize(20, 10, { ...base, mode: 'size', width: 100, height: 100 })).toEqual({ canvasW: 100, canvasH: 100, imageW: 20, imageH: 10 });
  });

  it('margin: the same on every side', () => {
    expect(canvasSize(30, 20, { ...base, mode: 'margin', margin: 5 })).toEqual({ canvasW: 40, canvasH: 30, imageW: 30, imageH: 20 });
  });
});

describe('padImage', () => {
  it('centres the picture on a coloured canvas', () => {
    const out = padImage(green(20, 10), base);
    expect([out.width, out.height]).toEqual([20, 20]);
    expect(at(out, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(out, 10, 10)).toEqual([0, 255, 0, 255]);
    expect(at(out, 10, 4)).toEqual([255, 0, 0, 255]);
    expect(at(out, 10, 5)).toEqual([0, 255, 0, 255]);
  });

  it('transparent background', () => {
    const out = padImage(green(20, 10), { ...base, background: 'transparent' });
    expect(at(out, 0, 0)[3]).toBe(0);
    expect(at(out, 10, 10)).toEqual([0, 255, 0, 255]);
  });

  it('blurred background takes its colour from the picture', () => {
    const out = padImage(green(20, 10), { ...base, background: 'blur' });
    expect(at(out, 0, 0)).toEqual([0, 255, 0, 255]);
  });

  it('size mode puts a shrunk picture in the middle', () => {
    const out = padImage(green(40, 20), { ...base, mode: 'size', width: 20, height: 20 });
    expect([out.width, out.height]).toEqual([20, 20]);
    expect(at(out, 10, 10)).toEqual([0, 255, 0, 255]);
    expect(at(out, 10, 1)).toEqual([255, 0, 0, 255]);
  });
});
