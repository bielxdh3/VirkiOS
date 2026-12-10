// Ported from SnapOtter's change-fps route (AGPL-3.0).
import { runVideoFilter, videoFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export const fpsFilter = (fps: number) => videoFilter(`fps=${fps}`);

export function changeFps(input: File, options: { fps: number }, run?: FFmpegOptions): Promise<File> {
  return runVideoFilter(input, run, 'fps', () => ({ filter: fpsFilter(options.fps) }));
}
