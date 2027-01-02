// Copied from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/change-speed/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, getFileExtension, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

function computeAudioFilter(speed: number): string {
  if (speed >= 0.5 && speed <= 2) {
    return `atempo=${speed}`;
  }

  const filters: string[] = [];
  let remainingSpeed = speed;

  while (remainingSpeed > 2) {
    filters.push('atempo=2.0');
    remainingSpeed /= 2;
  }

  while (remainingSpeed < 0.5) {
    filters.push('atempo=0.5');
    remainingSpeed /= 0.5;
  }

  filters.push(`atempo=${remainingSpeed.toFixed(2)}`);

  return filters.join(',');
}

export function changeVideoSpeed(file: File, { speed }: { speed: number }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const extension = getFileExtension(file.name);
    const fileName = tempFile(extension ? `.${extension}` : '');
    const outputName = tempFile('.mp4');
    await ffmpeg.writeFile(fileName, await fetchFile(file));

    await ffmpeg.exec([
      '-i',
      fileName,
      '-vf',
      `setpts=${1 / speed}*(PTS-STARTPTS)`,
      '-filter:a',
      computeAudioFilter(speed),
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-c:a',
      'aac',
      '-fps_mode',
      'passthrough',
      '-enc_time_base',
      '1/1000',
      '-bsf:v',
      `setts=duration=if(N\\,PTS-PREV_INPTS\\,DURATION/${speed})`,
      outputName,
    ]);

    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(file)}-${speed}x.mp4`, 'video/mp4');
  }, run);
}
