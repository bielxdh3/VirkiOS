// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/gif/images-to-gif/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { assertWhole, execEveryInput } from '../_omni-utils/video-checks';
import { getFileExtension, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

// By content, not by name: phones and messengers often save a JPEG as ".png".
const SIGNATURES = { png: 0x89, jpeg: 0xFF, webp: 0x52 };
const formatOf = (data: Uint8Array) => Object.entries(SIGNATURES).find(([, first]) => data[0] === first)?.[0];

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

    const pictures: { name: string; format: string | undefined }[] = [];
    for (const file of input) {
      const inputName = tempFile(`.${getFileExtension(file.name) || 'jpg'}`);
      const data = await fetchFile(file);
      assertWhole(file.name, data);
      pictures.push({ name: inputName, format: formatOf(data) });
      await ffmpeg.writeFile(inputName, data);
    }

    // The concat demuxer reads every picture with the first one's decoder: a mixed set has to become all PNG first.
    const mixed = new Set(pictures.map((picture) => picture.format).filter(Boolean)).size > 1;
    for (const { name, format } of pictures) {
      if (mixed && format !== 'png') {
        const converted = tempFile('.png');
        await execEveryInput(ffmpeg, ['-i', name, '-frames:v', '1', converted]);
        fileNames.push(converted);
      }
      else {
        fileNames.push(name);
      }
    }

    // The concat demuxer ignores the last duration, so the last picture is listed twice.
    const listContent = `${fileNames.map((name) => `file '${name}'\nduration ${durationSeconds}`).join('\n')}\nfile '${fileNames[fileNames.length - 1]}'`;

    await ffmpeg.writeFile(listName, listContent);

    // Still pictures are read on a 1/25 s clock, which turned 50 ms into 40 ms: set each time exactly.
    const filter = `settb=1/1000,setpts=N*${durationSeconds}/TB,scale=iw:-2:flags=lanczos`;
    await execEveryInput(ffmpeg, ['-f', 'concat', '-safe', '0', '-i', listName, '-vf', filter, '-loop', '0', '-fps_mode', 'vfr', '-r', '100', outputName]);

    return mediaFile(await ffmpeg.readFile(outputName), 'animated.gif', 'image/gif');
  }, run);
}
