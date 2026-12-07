// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/trim/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

// A copy can only start on a keyframe, and `-ss` (even `-ss 0`) skips the one most videos have, leaving sound with no
// picture. So a cut from the start copies without seeking; a later one encodes again, which also makes it exact.
const COPY = ['-c', 'copy'];
const ENCODE = ['-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac'];

export function trimVideo(input: File, { start, end }: { start: number; end?: number }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputName = tempFile('.mp4');
    const outputName = tempFile('.mp4');

    await ffmpeg.writeFile(inputName, await fetchFile(input));

    const from = start > 0 ? ['-ss', start.toString()] : [];
    const to = end === undefined ? [] : ['-to', end.toString()];
    await ffmpeg.exec(['-i', inputName, ...from, ...to, ...(start > 0 ? ENCODE : COPY), outputName]);

    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input)}_trimmed.mp4`, 'video/mp4');
  }, run);
}
