// Ported from SnapOtter's aspect-pad route and its canvasFor helper in media-tool.ts (AGPL-3.0).
import { hexColor, runVideoFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export const TARGETS = { '16:9': [16, 9], '9:16': [9, 16], '1:1': [1, 1], '4:3': [4, 3], '3:4': [3, 4] } as const;
export type TargetKey = keyof typeof TARGETS;

/** The smallest canvas of ratio `rw:rh` that holds a `w`x`h` picture (even sizes, as the encoder needs). */
export function canvasFor(w: number, h: number, rw: number, rh: number): { cw: number; ch: number } {
  let cw: number;
  let ch: number;
  if (w * rh >= h * rw) {
    cw = w;
    ch = Math.round((w * rh) / rw);
  }
  else {
    ch = h;
    cw = Math.round((h * rw) / rh);
  }
  cw += cw % 2;
  ch += ch % 2;
  return { cw, ch };
}

export const padFilter = (cw: number, ch: number, colour: string) => `pad=${cw}:${ch}:(ow-iw)/2:(oh-ih)/2:color=${colour}`;

export function padToAspect(input: File, options: { target: TargetKey; color: string }, run?: FFmpegOptions): Promise<File> {
  return runVideoFilter(input, run, 'padded', ({ info }) => {
    const [rw, rh] = TARGETS[options.target];
    const { cw, ch } = canvasFor(info.video.width, info.video.height, rw, rh);
    return { filter: padFilter(cw, ch, hexColor(options.color, '#000000')) };
  });
}
