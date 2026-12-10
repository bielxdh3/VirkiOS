// Ported from SnapOtter's fade-audio route (AGPL-3.0).
import { InputError, runAudioFilter, seconds } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

/** The `afade` chain for a clip of `durationS` seconds, or null when there is nothing to fade. */
export function fadeFilter(fadeIn: number, fadeOut: number, durationS: number): string | null {
  const fin = Math.min(fadeIn, durationS);
  const fout = Math.min(fadeOut, durationS);
  const parts: string[] = [];
  if (seconds(fin) !== '0') {
    parts.push(`afade=t=in:st=0:d=${seconds(fin)}`);
  }
  if (seconds(fout) !== '0') {
    parts.push(`afade=t=out:st=${seconds(Math.max(0, durationS - fout))}:d=${seconds(fout)}`);
  }
  return parts.length ? parts.join(',') : null;
}

export function fadeAudio(input: File, options: { fadeIn: number; fadeOut: number }, run?: FFmpegOptions): Promise<File> {
  if (options.fadeIn <= 0 && options.fadeOut <= 0) {
    return Promise.reject(new InputError('fade-none', 'both fades are zero'));
  }
  return runAudioFilter(input, run, 'fade', ({ info }) => {
    // The fade-out starts counting from the end, so the length has to be known.
    if (info.durationS === null && options.fadeOut > 0) {
      throw new InputError('no-length', 'the length of the audio is unknown');
    }
    const filter = fadeFilter(options.fadeIn, options.fadeOut, info.durationS ?? Infinity);
    if (!filter) {
      throw new InputError('fade-none', 'the audio is too short for the fade');
    }
    return { filter };
  });
}
