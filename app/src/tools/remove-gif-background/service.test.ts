import { describe, expect, it } from 'vitest';
import { at, solid } from '../_image-gaps/test-helpers';
import { binarizeAlpha, composeFrames, decodeGif, frameRate, gifArgs } from './service';
import type { RawFrame } from './service';

const full = (w: number, h: number, color: number[]): RawFrame => ({ patch: new Uint8ClampedArray(Array.from({ length: w * h }, () => color).flat()), dims: { left: 0, top: 0, width: w, height: h }, delay: 100, disposalType: 0 });
const dot = (left: number, color: number[], disposalType: number): RawFrame => ({ patch: new Uint8ClampedArray(color), dims: { left, top: 0, width: 1, height: 1 }, delay: 50, disposalType });

describe('composeFrames', () => {
  it('a later frame is drawn over the earlier ones (disposal 0 keeps what was there)', () => {
    const frames = composeFrames(3, 1, [dot(0, [255, 0, 0, 255], 0), dot(1, [0, 255, 0, 255], 0)]);
    expect(at(frames[0].pixels, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(frames[1].pixels, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(frames[1].pixels, 1, 0)).toEqual([0, 255, 0, 255]);
    expect(frames.map((f) => f.delay)).toEqual([50, 50]);
  });

  it('disposal 2 clears the previous frame area before the next one', () => {
    const frames = composeFrames(3, 1, [dot(0, [255, 0, 0, 255], 2), dot(1, [0, 255, 0, 255], 0)]);
    expect(at(frames[1].pixels, 0, 0)[3]).toBe(0);
    expect(at(frames[1].pixels, 1, 0)).toEqual([0, 255, 0, 255]);
  });

  it('disposal 3 goes back to what was there before that frame', () => {
    const frames = composeFrames(3, 1, [full(3, 1, [10, 10, 10, 255]), dot(1, [255, 0, 0, 255], 3), dot(2, [0, 0, 255, 255], 0)]);
    expect(at(frames[1].pixels, 1, 0)).toEqual([255, 0, 0, 255]);
    expect(at(frames[2].pixels, 1, 0)).toEqual([10, 10, 10, 255]);
    expect(at(frames[2].pixels, 2, 0)).toEqual([0, 0, 255, 255]);
  });

  it('transparent parts of a frame leave the picture below visible; frames are independent copies', () => {
    const frames = composeFrames(2, 1, [dot(0, [9, 9, 9, 255], 0), dot(0, [0, 0, 0, 0], 0)]);
    expect(at(frames[1].pixels, 0, 0)).toEqual([9, 9, 9, 255]);
    expect(frames[0].pixels).not.toBe(frames[1].pixels);
  });
});

describe('decodeGif', () => {
  it('reads a real GIF (1 x 1, one frame)', () => {
    const bytes = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), (c) => c.charCodeAt(0));
    const gif = decodeGif(bytes);
    expect([gif.width, gif.height, gif.frames.length]).toEqual([1, 1, 1]);
  });

  it('refuses bytes that are not a GIF', () => {
    expect(() => decodeGif(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow();
  });
});

describe('frameRate, binarizeAlpha, gifArgs', () => {
  it('frame rate is the average, treats 0 as 100 ms and stays within 1 and 50', () => {
    expect(frameRate([100, 100])).toBe(10);
    expect(frameRate([0, 0])).toBe(10);
    expect(frameRate([20, 20])).toBe(50);
    expect(frameRate([10000])).toBe(1);
    expect(frameRate([])).toBe(10);
  });

  it('alpha is cut at the threshold', () => {
    const p = solid(3, 1, [1, 2, 3, 0]);
    p.data[3] = 127;
    p.data[7] = 128;
    p.data[11] = 255;
    expect([p.data[3], p.data[7], p.data[11]]).toEqual([127, 128, 255]);
    const out = binarizeAlpha(p);
    expect([out.data[3], out.data[7], out.data[11]]).toEqual([0, 255, 255]);
  });

  it('ffmpeg keeps a see-through colour in the palette', () => {
    const args = gifArgs('f%05d.png', 'o.gif', 12.5);
    expect(args).toEqual(['-framerate', '12.5', '-i', 'f%05d.png', '-filter_complex', '[0:v]split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=alpha_threshold=128', '-loop', '0', '-f', 'gif', 'o.gif']);
  });
});
