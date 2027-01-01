// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/converters/audio-converter/{service,types}.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { getFileExtension } from '../_omni-utils/audio';
import type { TaskOptions } from '../_omni-utils/audio';

export const AUDIO_FORMATS = {
  // Lossy formats
  mp3: { codec: 'libmp3lame', bitrate: '192k', quality: null, mimeType: 'audio/mpeg' },
  aac: { codec: 'aac', bitrate: '192k', quality: null, mimeType: 'audio/aac' },
  // Vorbis refuses a fixed high bitrate on low sample rates. Quality 6 keeps the output stable across input rates.
  ogg: { codec: 'libvorbis', bitrate: null, quality: '6', mimeType: 'audio/ogg' },

  // Lossless formats
  wav: { codec: 'pcm_s16le', bitrate: null, quality: null, mimeType: 'audio/wav' },
  flac: { codec: 'flac', bitrate: null, quality: null, mimeType: 'audio/flac' },
} as const;

export type AudioFormat = keyof typeof AUDIO_FORMATS;

/** Converts input audio file to selected output format. Returns the input itself when it already has that format. */
export async function convertAudio(input: File, options: { outputFormat: AudioFormat }, task?: TaskOptions): Promise<File> {
  const inputExt = getFileExtension(input.name);

  if (inputExt === options.outputFormat) {
    return input;
  }

  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputFileName = tempFile(inputExt ? `.${inputExt}` : '');

    const outputFileName = tempFile(`.${options.outputFormat}`);

    await ffmpeg.writeFile(inputFileName, await fetchFile(input));

    const { codec, bitrate, quality, mimeType } = AUDIO_FORMATS[options.outputFormat];

    const args = bitrate
      ? ['-i', inputFileName, '-c:a', codec, '-b:a', bitrate, outputFileName]
      : quality
        ? ['-i', inputFileName, '-c:a', codec, '-q:a', quality, outputFileName]
        : ['-i', inputFileName, '-c:a', codec, outputFileName];

    await ffmpeg.exec(args);

    const data = await ffmpeg.readFile(outputFileName);

    const blob = new Blob([new Uint8Array(data as Uint8Array)], { type: mimeType });

    const baseName = input.name.replace(/\.[^.]+$/, '');

    return new File([blob], `${baseName}.${options.outputFormat}`, { type: mimeType });
  }, task);
}
