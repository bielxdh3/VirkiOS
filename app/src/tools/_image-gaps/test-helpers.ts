// Small pictures for the tests: `px(2, 1, [255, 0, 0, 255, 0, 255, 0, 255])`.
import { createPixels } from './pixels';
import type { Pixels, Rgba } from './pixels';

export { px, solid, at };

function px(width: number, height: number, bytes: number[]): Pixels {
  const out = createPixels(width, height);
  out.data.set(bytes);
  return out;
}

const solid = (width: number, height: number, color: Rgba): Pixels => createPixels(width, height, color);

const at = (p: Pixels, x: number, y: number): number[] => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
