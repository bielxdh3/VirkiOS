// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/audio/trim/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { InputError, getFileExtension } from '../_omni-utils/audio';
import type { TaskOptions } from '../_omni-utils/audio';

/** Seconds of "ss", "mm:ss" or "hh:mm:ss", with optional decimals; NaN for anything else. */
function toSeconds(time: string): number {
  if (!/^(\d+:){0,2}\d+(\.\d+)?$/.test(time.trim())) {
    return Number.NaN;
  }
  return time.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export async function trimAudio(input: File, options: { startTime: string; endTime: string; outputFormat: 'mp3' | 'aac' | 'wav' }, task?: TaskOptions): Promise<File> {
  const { startTime, endTime, outputFormat } = options;
  // Also false when either side is not a time (NaN).
  if (!(toSeconds(endTime) > toSeconds(startTime))) {
    throw new InputError('invalid-time', `invalid stretch: "${startTime}" to "${endTime}"`);
  }

  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    // The original left the dot out of this name.
    const inputName = tempFile(`.${getFileExtension(input.name)}`);
    const outputName = tempFile(`.${outputFormat}`);

    await ffmpeg.writeFile(inputName, await fetchFile(input));

    const cut = ['-i', inputName, '-ss', startTime, '-to', endTime];
    let args: string[] = [...cut, '-c', 'copy'];

    // Add format-specific arguments
    if (outputFormat === 'mp3') {
      args = [...cut, '-ar', '44100', '-ac', '2', '-b:a', '192k', '-f', 'mp3', outputName];
    }
    else if (outputFormat === 'aac') {
      args = [...cut, '-c:a', 'aac', '-b:a', '192k', '-f', 'adts', outputName];
    }
    else if (outputFormat === 'wav') {
      args = [...cut, '-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2', '-f', 'wav', outputName];
    }

    await ffmpeg.exec(args);

    const trimmedAudio = await ffmpeg.readFile(outputName);

    const blob = new Blob([new Uint8Array(trimmedAudio as Uint8Array)], { type: `audio/${outputFormat}` });

    return new File([blob], `${input.name.replace(/\.[^/.]+$/, '')}_trimmed.${outputFormat}`, { type: `audio/${outputFormat}` });
  }, task);
}
