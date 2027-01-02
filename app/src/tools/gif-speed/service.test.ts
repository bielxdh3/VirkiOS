import { describe, expect, it } from 'vitest';
import { scaleGifFrameDelays } from './service';

function onePixelGif(...delays: number[]): Uint8Array {
  const frame = (delay: number) => [
    0x21, 0xf9, 4, 0,
    delay & 0xff, delay >> 8,
    0, 0,
    0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0,
    2, 2, 0x44, 0x01, 0,
  ];

  return new Uint8Array([
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
    1, 0, 1, 0, 0x80, 0, 0,
    0, 0, 0, 0xff, 0xff, 0xff,
    ...delays.flatMap(frame),
    0x3b,
  ]);
}

describe('gif-speed', () => {
  it('scales every frame delay and keeps the GIF image data unchanged', () => {
    const input = onePixelGif(52, 48);
    const output = scaleGifFrameDelays(input, 0.25);

    expect(output).toEqual(onePixelGif(208, 192));
    expect(input).toEqual(onePixelGif(52, 48));
  });

  it('treats zero and one-centisecond delays as the browser 100 ms default before scaling', () => {
    expect(scaleGifFrameDelays(onePixelGif(0, 1), 4)).toEqual(onePixelGif(3, 3));
  });

  it('refuses a speed whose requested frame delay is below 20 ms', () => {
    expect(() => scaleGifFrameDelays(onePixelGif(2), 2)).toThrow(/20 ms/i);
  });

  it('rejects a malformed GIF and a non-positive speed', () => {
    expect(() => scaleGifFrameDelays(new Uint8Array([1, 2, 3]), 1)).toThrow(/GIF/i);
    expect(() => scaleGifFrameDelays(onePixelGif(10), 0)).toThrow(/speed/i);
  });
});
