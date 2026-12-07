// Copied from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/rotate/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export type RotationAngle = 90 | 180 | 270;

const rotateMap: Record<RotationAngle, string> = {
  90: 'transpose=1',
  180: 'transpose=2,transpose=2',
  270: 'transpose=2',
};

export function rotateVideo(input: File, { rotation }: { rotation: RotationAngle }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputName = tempFile('.mp4');
    const outputName = tempFile('.mp4');

    await ffmpeg.writeFile(inputName, await fetchFile(input));

    await ffmpeg.exec(['-i', inputName, '-vf', rotateMap[rotation], '-c:v', 'libx264', '-preset', 'ultrafast', outputName]);

    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input)}_rotated.mp4`, 'video/mp4');
  }, run);
}
