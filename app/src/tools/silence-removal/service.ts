// Ported from SnapOtter's silence-removal route (AGPL-3.0).
import { runAudioFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

/** Cuts the silence at the start and every silence longer than `minSilenceS` seconds. */
export function silenceFilter(thresholdDb: number, minSilenceS: number): string {
  return `silenceremove=start_periods=1:start_threshold=${thresholdDb}dB:start_silence=0.1:stop_periods=-1:stop_threshold=${thresholdDb}dB:stop_duration=${minSilenceS}`;
}

export function removeSilence(input: File, options: { thresholdDb: number; minSilenceS: number }, run?: FFmpegOptions): Promise<File> {
  return runAudioFilter(input, run, 'nosilence', () => ({ filter: silenceFilter(options.thresholdDb, options.minSilenceS) }));
}
