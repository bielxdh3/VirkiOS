// Ported from SnapOtter's reverse-audio route (AGPL-3.0); the length limit is new (see below).
import { InputError, runAudioFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

/** `areverse` holds the whole decoded sound in memory (32-bit samples), and the browser gives the engine about 2 GB. */
export const MAX_REVERSE_BYTES = 600 * 1024 * 1024;

export function reversedBytes(durationS: number, sampleRate: number, channels: number): number {
  return durationS * sampleRate * channels * 4;
}

export function reverseAudio(input: File, run?: FFmpegOptions): Promise<File> {
  return runAudioFilter(input, run, 'reversed', ({ info }) => {
    if (info.durationS !== null && reversedBytes(info.durationS, info.audio.sampleRate, info.audio.channels) > MAX_REVERSE_BYTES) {
      throw new InputError('too-long', `the audio is too long to reverse (${Math.round(info.durationS)} s)`);
    }
    return { filter: 'areverse' };
  });
}
