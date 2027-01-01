import { describe, expect, it } from 'vitest';
import { frameRate, gifToWebpArgs, isGif, isWebp, webpToGifArgs } from './service';
import type { ConvertOptions } from './service';

const base: ConvertOptions = { quality: 80, lossless: false, resizePercent: 100 };

describe('gifToWebpArgs', () => {
  it('lossy, looping forever, no sound', () => {
    expect(gifToWebpArgs('a.gif', 'b.webp', base)).toEqual(['-i', 'a.gif', '-vcodec', 'libwebp', '-lossless', '0', '-q:v', '80', '-loop', '0', '-an', '-f', 'webp', 'b.webp']);
  });

  it('lossless and a smaller size', () => {
    const args = gifToWebpArgs('a.gif', 'b.webp', { quality: 90, lossless: true, resizePercent: 50 });
    expect(args).toContain('-lossless');
    expect(args[args.indexOf('-lossless') + 1]).toBe('1');
    expect(args[args.indexOf('-vf') + 1]).toBe('scale=trunc(iw*0.5/2)*2:-2:flags=lanczos');
  });
});

describe('webpToGifArgs', () => {
  it('reads the numbered frames at the given rate and builds a palette', () => {
    expect(webpToGifArgs('f%05d.png', 'o.gif', 12.5, base)).toEqual([
      '-framerate', '12.5', '-i', 'f%05d.png', '-filter_complex', '[0:v]split[a][b];[a]palettegen[p];[b][p]paletteuse', '-loop', '0', '-f', 'gif', '-fps_mode', 'vfr', '-r', '100', 'o.gif',
    ]);
  });

  it('a smaller size scales before the palette', () => {
    const args = webpToGifArgs('f%05d.png', 'o.gif', 10, { ...base, resizePercent: 50 });
    expect(args[args.indexOf('-filter_complex') + 1]).toBe('[0:v]scale=trunc(iw*0.5):-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse');
  });
});

describe('frameRate', () => {
  it('averages the durations (microseconds)', () => {
    expect(frameRate([100000, 100000])).toBe(10);
    expect(frameRate([40000, 60000])).toBe(20);
  });

  it('falls back to 10 and stays between 1 and 50', () => {
    expect(frameRate([])).toBe(10);
    expect(frameRate([0, 0])).toBe(10);
    expect(frameRate([1000])).toBe(50);
    expect(frameRate([5_000_000])).toBe(1);
  });
});

describe('file types', () => {
  it('recognises GIF and WebP by their first bytes', () => {
    expect(isGif(Uint8Array.from([0x47, 0x49, 0x46, 0x38]))).toBe(true);
    expect(isGif(Uint8Array.from([0x52, 0x49, 0x46, 0x46]))).toBe(false);
    const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(isWebp(webp)).toBe(true);
    expect(isWebp(Uint8Array.from([0x47, 0x49, 0x46]))).toBe(false);
  });
});
