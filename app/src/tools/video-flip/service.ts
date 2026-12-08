// Copied from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/flip/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export type FlipOrientation = 'horizontal' | 'vertical';

const flipMap: Record<FlipOrientation, string> = {
  horizontal: 'hflip',
  vertical: 'vflip',
};

export function flipVideo(input: File, orientation: FlipOrientation, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputName = tempFile('.mp4');
    const outputName = tempFile('.mp4');
    await ffmpeg.writeFile(inputName, await fetchFile(input));

    await ffmpeg.exec(['-i', inputName, '-vf', flipMap[orientation], '-c:v', 'libx264', '-preset', 'ultrafast', outputName]);

    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input)}_flipped.mp4`, 'video/mp4');
  }, run);
}
