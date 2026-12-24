// Ported from SnapOtter's normalize-audio route (AGPL-3.0); the target loudness is an option here.
import { runAudioFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export const normalizeFilter = (targetLufs: number) => `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11:linear=false`;

/**
 * loudnorm works at 192 kHz inside and would write 192 kHz, so the source rate is restored with `-ar` (SnapOtter uses
 * an `aresample` filter, which fails after loudnorm on AAC input in this core).
 */
export function normalizeAudio(input: File, options: { targetLufs: number }, run?: FFmpegOptions): Promise<File> {
  return runAudioFilter(input, run, 'normalized', ({ info }) => ({ filter: normalizeFilter(options.targetLufs), after: ['-ar', String(info.audio.sampleRate)] }));
}
