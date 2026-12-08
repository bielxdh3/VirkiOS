// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/audio/extract-audio/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import type { TaskOptions } from '../_omni-utils/audio';

export async function extractAudioFromVideo(input: File, options: { outputFormat: 'aac' | 'mp3' | 'wav' }, task?: TaskOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const { outputFormat } = options;

    const inputName = tempFile('.mp4');
    const outputName = tempFile(`.${outputFormat}`);

    await ffmpeg.writeFile(inputName, await fetchFile(input));

    const args: string[] = ['-i', inputName, '-vn'];

    if (outputFormat === 'mp3') {
      args.push('-ar', '44100', '-ac', '2', '-b:a', '192k', '-f', 'mp3', outputName);
    }
    else if (outputFormat === 'wav') {
      args.push('-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2', '-f', 'wav', outputName);
    }
    else {
      // Default to AAC or copy
      args.push('-acodec', 'copy', outputName);
    }

    await ffmpeg.exec(args);

    const extractedAudio = await ffmpeg.readFile(outputName);

    const blob = new Blob([new Uint8Array(extractedAudio as Uint8Array)], { type: `audio/${outputFormat}` });

    return new File([blob], `${input.name.replace(/\.[^/.]+$/, '')}_audio.${outputFormat}`, { type: `audio/${outputFormat}` });
  }, task);
}
