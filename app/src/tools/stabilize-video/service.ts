// Based on SnapOtter's stabilize-video route (AGPL-3.0). SnapOtter uses libvidstab (two passes), which this core does
// not have, so the single-pass `deshake` filter does the work: it steadies small shakes but not as well as vidstab.
import { runVideoFilter, videoFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export type Stability = 'light' | 'medium' | 'strong';

/** How far (in pixels) deshake looks for the movement between two pictures. FFmpeg takes only multiples of 16, up to 64. */
export const SEARCH_RANGE: Record<Stability, number> = { light: 16, medium: 32, strong: 64 };

export const deshakeFilter = (strength: Stability) => videoFilter(`deshake=rx=${SEARCH_RANGE[strength]}:ry=${SEARCH_RANGE[strength]}:edge=mirror`);

export function stabilizeVideo(input: File, options: { strength: Stability }, run?: FFmpegOptions): Promise<File> {
  return runVideoFilter(input, run, 'stabilized', () => ({ filter: deshakeFilter(options.strength) }));
}
