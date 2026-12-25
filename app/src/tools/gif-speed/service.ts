// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/gif/change-speed/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { assertWhole, execEveryInput } from '../_omni-utils/video-checks';
import { mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export function changeGifSpeed(input: File, { speed }: { speed: number }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputName = tempFile('.gif');
    const outputName = tempFile('.gif');

    const data = await fetchFile(input);
    assertWhole(input.name, data);
    await ffmpeg.writeFile(inputName, data);

    await execEveryInput(ffmpeg, [
      '-i',
      inputName,
      '-filter_complex',
      `[0:v]setpts=${1 / speed}*PTS,split[a][b];[a]palettegen[p];[b][p]paletteuse`,
      '-f',
      'gif',
      '-fps_mode',
      'vfr',
      '-r',
      '100',
      outputName,
    ]);

    return mediaFile(await ffmpeg.readFile(outputName), input.name.replace('.gif', `-${speed}x.gif`), 'image/gif');
  }, run);
}
