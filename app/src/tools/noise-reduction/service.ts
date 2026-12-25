// Ported from SnapOtter's noise-reduction route (AGPL-3.0).
import { runAudioFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export type NoiseStrength = 'light' | 'medium' | 'strong';

/** How many decibels of noise `afftdn` removes at each strength. */
export const NOISE_REDUCTION_DB: Record<NoiseStrength, number> = { light: 6, medium: 12, strong: 24 };

export const noiseFilter = (strength: NoiseStrength) => `afftdn=nr=${NOISE_REDUCTION_DB[strength]}:nf=-20:tn=1`;

export function reduceNoise(input: File, options: { strength: NoiseStrength }, run?: FFmpegOptions): Promise<File> {
  return runAudioFilter(input, run, 'denoised', () => ({ filter: noiseFilter(options.strength) }));
}
