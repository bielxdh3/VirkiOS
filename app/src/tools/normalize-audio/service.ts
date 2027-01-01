// Ported from SnapOtter's normalize-audio route (AGPL-3.0); the target loudness is an option here.
import { loudnormFilter, runAudioFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

/**
 * loudnorm works at 192 kHz inside and would write 192 kHz, so the source rate is restored with `-ar` (SnapOtter uses
 * an `aresample` filter, which fails after loudnorm on AAC input in this core).
 */
export function normalizeAudio(input: File, options: { targetLufs: number }, run?: FFmpegOptions): Promise<File> {
  return runAudioFilter(input, run, 'normalized', ({ info }) => ({ filter: loudnormFilter(options.targetLufs, info.durationS), after: ['-ar', String(info.audio.sampleRate)] }));
}
