// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/audio/loop-audio/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { getFileExtension } from '../_omni-utils/audio';
import type { TaskOptions } from '../_omni-utils/audio';

export async function loopAudio(input: File, options: { loops: number }, task?: TaskOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const extension = getFileExtension(input.name) || 'mp3';

    const inputFileName = tempFile(`.${extension}`);
    const outputFileName = tempFile(`.${extension}`);

    await ffmpeg.writeFile(inputFileName, await fetchFile(input));

    await ffmpeg.exec(['-stream_loop', String(options.loops - 1), '-i', inputFileName, '-c', 'copy', outputFileName]);

    const data = await ffmpeg.readFile(outputFileName);

    const blob = new Blob([new Uint8Array(data as Uint8Array)], { type: input.type });

    return new File([blob], `looped_${input.name}`, { type: input.type });
  }, task);
}
