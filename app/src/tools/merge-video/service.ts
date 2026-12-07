// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/merge-video/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { execEveryInput } from '../_omni-utils/video-checks';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export function mergeVideos(input: File[], run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const fileNames: string[] = [];
    const outputName = tempFile('.mp4');
    const concatListName = tempFile('.txt');

    for (const file of input) {
      const fileName = tempFile('.mp4');
      fileNames.push(fileName);
      await ffmpeg.writeFile(fileName, await fetchFile(file));
    }

    const concatList = fileNames.map((name) => `file '${name}'`).join('\n');
    await ffmpeg.writeFile(concatListName, new TextEncoder().encode(concatList));

    await execEveryInput(ffmpeg, [
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatListName,
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '30',
      '-c:a',
      'aac',
      outputName,
    ]);

    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input[0])}_merged_with_${input.length - 1}_videos.mp4`, 'video/mp4');
  }, run);
}
