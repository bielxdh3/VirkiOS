// Based on SnapOtter's pitch-shift route (AGPL-3.0). SnapOtter uses the `rubberband` filter, which this ffmpeg.wasm
// core does not have, so the pitch is moved by changing the sample rate (`asetrate`) and the duration is brought back
// with `atempo`. It is the classic method: fine for a few semitones, but the voice character changes too.
import { InputError, runAudioFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

/** `asetrate` raises the pitch and shortens the sound by `2^(n/12)`; `atempo` stretches it back to the same length. */
export function pitchFilter(semitones: number, sampleRate: number): string {
  const ratio = 2 ** (semitones / 12);
  return `asetrate=${Math.round(sampleRate * ratio)},aresample=${sampleRate},atempo=${(1 / ratio).toFixed(6)}`;
}

export function shiftPitch(input: File, options: { semitones: number }, run?: FFmpegOptions): Promise<File> {
  if (options.semitones === 0) {
    return Promise.reject(new InputError('no-shift', 'zero semitones changes nothing'));
  }
  return runAudioFilter(input, run, 'pitch', ({ info }) => ({ filter: pitchFilter(options.semitones, info.audio.sampleRate) }));
}
