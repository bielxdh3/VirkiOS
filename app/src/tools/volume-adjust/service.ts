// Ported from SnapOtter's volume-adjust route (AGPL-3.0); the percent unit is new.
import { runAudioFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export type VolumeUnit = 'db' | 'percent';

/** The ffmpeg `volume` value: decibels as `3dB`, a percentage as a factor. */
export function volumeFilter(unit: VolumeUnit, amount: number): string {
  return unit === 'db' ? `volume=${amount}dB` : `volume=${amount / 100}`;
}

export function adjustVolume(input: File, options: { unit: VolumeUnit; amount: number }, run?: FFmpegOptions): Promise<File> {
  return runAudioFilter(input, run, 'volume', () => ({ filter: volumeFilter(options.unit, options.amount) }));
}
