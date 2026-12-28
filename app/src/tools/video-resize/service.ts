// Copied from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/resize/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export interface ResizeOptions {
  width: number;
  height: number;
  maintainAspectRatio: boolean;
  mode: 'preset' | 'custom';
}

export function resizeVideo(input: File, options: ResizeOptions, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputName = tempFile('.mp4');
    const outputName = tempFile('.mp4');

    await ffmpeg.writeFile(inputName, await fetchFile(input));

    const maintainAspectRatio = options.mode === 'preset' || options.maintainAspectRatio;
    // -2 keeps the aspect ratio while staying divisible by 2 for libx264
    const scaleFilter = maintainAspectRatio
      ? `scale=${options.width}:-2`
      : `scale=${options.width}:${options.height},setsar=1`;

    await ffmpeg.exec(['-i', inputName, '-vf', scaleFilter, '-c:v', 'libx264', '-preset', 'medium', '-c:a', 'copy', outputName]);

    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input)}_${options.width}x${maintainAspectRatio ? 'auto' : options.height}.mp4`, 'video/mp4');
  }, run);
}
