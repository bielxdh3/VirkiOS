// Copied from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/gif/images-to-gif/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { getFileExtension, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export function imagesToGif(
  input: File[],
  { frameRateMode, frameRateValue }: { frameRateMode: 'fps' | 'delay'; frameRateValue: number },
  run?: FFmpegOptions,
): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const fileNames: string[] = [];
    const listName = tempFile('.txt');
    const outputName = tempFile('.gif');

    const durationSeconds = frameRateMode === 'fps' ? 1 / frameRateValue : frameRateValue / 1000;

    for (const file of input) {
      const inputName = tempFile(`.${getFileExtension(file.name) || 'jpg'}`);
      fileNames.push(inputName);
      await ffmpeg.writeFile(inputName, await fetchFile(file));
    }

    // The concat demuxer ignores the last duration, so the last picture is listed twice.
    const listContent = `${fileNames.map((name) => `file '${name}'\nduration ${durationSeconds}`).join('\n')}\nfile '${fileNames[fileNames.length - 1]}'`;

    await ffmpeg.writeFile(listName, listContent);

    await ffmpeg.exec(['-f', 'concat', '-safe', '0', '-i', listName, '-vf', 'scale=iw:-2:flags=lanczos', '-loop', '0', outputName]);

    return mediaFile(await ffmpeg.readFile(outputName), 'animated.gif', 'image/gif');
  }, run);
}
