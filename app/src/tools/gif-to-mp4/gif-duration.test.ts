import { describe, expect, it } from 'vitest';
import { gifDuration } from './gif-duration';

// A 1x1 GIF with a two-colour table and one frame per delay, in hundredths of a second.
function gif(...delays: number[]) {
  const frames = delays.flatMap(delay => [0x21, 0xF9, 4, 4, delay & 255, delay >> 8, 0, 0, 0x2C, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 0x01, 0]);
  return new Uint8Array([...'GIF89a'].map(c => c.charCodeAt(0)).concat(1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255, frames, 0x3B));
}

describe('gifDuration', () => {
  it('adds the delay of every frame, the last one included', () => {
    expect(gifDuration(gif(100, 100))).toBe(2);
    expect(gifDuration(gif(300, 25))).toBe(3.25);
  });

  it('plays a delay under 2/100 s as 10/100 s', () => {
    expect(gifDuration(gif(0, 1, 2))).toBeCloseTo(0.22);
  });

  it('is zero for bytes without frames', () => {
    expect(gifDuration(new Uint8Array([1, 2, 3]))).toBe(0);
  });
});
