// Copied from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/compress/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export function compressVideo(input: File, options: { width: number; crf: number }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputName = tempFile('.mp4');
    const outputName = tempFile('.mp4');

    await ffmpeg.writeFile(inputName, await fetchFile(input));

    await ffmpeg.exec([
      '-i',
      inputName,
      // Height -2 keeps the aspect ratio.
      '-vf',
      `scale=${options.width}:-2`,
      '-c:v',
      'libx264',
      '-crf',
      options.crf.toString(),
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      outputName,
    ]);

    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input)}_compressed_${options.width}p.mp4`, 'video/mp4');
  }, run);
}
