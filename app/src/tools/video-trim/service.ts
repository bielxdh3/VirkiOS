// Copied from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/trim/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export function trimVideo(input: File, { start, end }: { start: number; end?: number }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputName = tempFile('.mp4');
    const outputName = tempFile('.mp4');

    await ffmpeg.writeFile(inputName, await fetchFile(input));

    await ffmpeg.exec(['-i', inputName, '-ss', start.toString(), ...(end === undefined ? [] : ['-to', end.toString()]), '-c', 'copy', outputName]);

    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input)}_trimmed.mp4`, 'video/mp4');
  }, run);
}
