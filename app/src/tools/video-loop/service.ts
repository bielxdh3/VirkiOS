// Copied from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/loop/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

/** Plays the video `loops` times in a row. The caller keeps the file as it is for fewer than 2. */
export function loopVideo(input: File, { loops }: { loops: number }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputName = tempFile('.mp4');
    const outputName = tempFile('.mp4');
    await ffmpeg.writeFile(inputName, await fetchFile(input));

    await ffmpeg.exec(['-stream_loop', (loops - 1).toString(), '-i', inputName, '-c:v', 'libx264', '-preset', 'ultrafast', outputName]);

    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input)}_looped.mp4`, 'video/mp4');
  }, run);
}
