// Ported from SnapOtter's split-audio route (AGPL-3.0): the "every N seconds" and "equal parts" modes, and the
// handling of a too-short tail. SnapOtter cuts with ffmpeg's segment muxer; here every part is cut on its own with
// `-ss`/`-to`, which needs no directory listing and keeps one part in memory at a time.
import { zipSync } from 'fflate';
import { runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import { InputError, extOf, probeMedia, readOutput, stageInput } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export type SplitOptions = { mode: 'time'; segmentS: number } | { mode: 'parts'; parts: number };

/** A part shorter than this is joined to the one before it: ffmpeg cannot reliably write a clip of a frame or two. */
export const MIN_TAIL_S = 0.1;
export const MAX_PARTS = 100;

/** `[from, to]` seconds of every part, or an empty list when the audio fits in one part. */
export function splitBoundaries(durationS: number, options: SplitOptions): [number, number][] {
  const length = options.mode === 'parts' ? durationS / options.parts : options.segmentS;
  const parts: [number, number][] = [];
  for (let from = 0; from < durationS - 1e-9; from += length) {
    parts.push([from, Math.min(durationS, from + length)]);
  }
  const last = parts[parts.length - 1];
  if (last && parts.length > 1 && last[1] - last[0] < MIN_TAIL_S) {
    parts.pop();
    parts[parts.length - 1][1] = durationS;
  }
  return parts.length < 2 ? [] : parts;
}

export function splitAudio(input: File, options: SplitOptions, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mp3');
    const info = await probeMedia(task.ffmpeg, task.tempFile, inName);
    if (!info.audio) {
      throw new InputError('no-audio', 'the file has no audio track');
    }
    if (info.durationS === null) {
      throw new InputError('no-length', 'the length of the audio is unknown');
    }
    const bounds = splitBoundaries(info.durationS, options);
    if (!bounds.length) {
      throw new InputError('nothing-to-split', 'the audio fits in a single part');
    }
    if (bounds.length > MAX_PARTS) {
      throw new InputError('too-many-parts', `${bounds.length} parts`);
    }

    const ext = extOf(input.name) || '.mp3';
    // Copying FLAC keeps the whole file's length in every part's header, and copying PCM cuts only between blocks of
    // about 0.1 s, so both are encoded again with their own codec (still lossless).
    const encoder = ext === '.flac' ? 'flac' : info.audio.codec.startsWith('pcm_') ? info.audio.codec : null;
    const codec = encoder ? ['-c:a', encoder] : ['-c', 'copy'];
    const digits = String(bounds.length).length;
    const files: Record<string, Uint8Array> = {};
    for (const [index, [from, to]] of bounds.entries()) {
      const partName = task.tempFile(ext);
      await task.ffmpeg.exec(['-ss', String(from), '-to', String(to), '-i', inName, '-vn', ...codec, partName]);
      files[`${baseName(input)}_part-${String(index + 1).padStart(digits, '0')}${ext}`] = await readOutput(task, partName);
      await task.ffmpeg.deleteFile(partName).catch(() => {});
    }
    // Audio is already compressed: storing it is as small as deflating it and much faster.
    return mediaFile(zipSync(files, { level: 0 }), `${baseName(input)}_parts.zip`, 'application/zip');
  }, run);
}
