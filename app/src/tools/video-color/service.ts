// Ported from SnapOtter's video-color route (AGPL-3.0).
import { runVideoFilter, videoFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export interface ColorOptions {
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
}

export const colorFilter = (o: ColorOptions) => videoFilter(`eq=brightness=${o.brightness}:contrast=${o.contrast}:saturation=${o.saturation}:gamma=${o.gamma}`);

export function adjustVideoColor(input: File, options: ColorOptions, run?: FFmpegOptions): Promise<File> {
  return runVideoFilter(input, run, 'color', () => ({ filter: colorFilter(options) }));
}
