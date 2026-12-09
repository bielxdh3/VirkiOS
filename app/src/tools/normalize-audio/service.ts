// Ported from SnapOtter's normalize-audio route (AGPL-3.0); the target loudness is an option here.
import { runAudioFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

/**
 * loudnorm works at 192 kHz inside and would write 192 kHz, so the source rate is restored: the file does not
 * grow for nothing.
 */
export function normalizeFilter(targetLufs: number, sampleRate: number): string {
  return `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11,aresample=${sampleRate}`;
}

export function normalizeAudio(input: File, options: { targetLufs: number }, run?: FFmpegOptions): Promise<File> {
  return runAudioFilter(input, run, 'normalized', ({ info }) => ({ filter: normalizeFilter(options.targetLufs, info.audio.sampleRate) }));
}
