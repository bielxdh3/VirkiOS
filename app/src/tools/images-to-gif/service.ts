// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/gif/images-to-gif/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { assertWhole, execEveryInput } from '../_omni-utils/video-checks';
import { getFileExtension, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

// By content, not by name: phones and messengers often save a JPEG as ".png".
const SIGNATURES = { png: 0x89, jpeg: 0xFF, webp: 0x52 };
const formatOf = (data: Uint8Array) => Object.entries(SIGNATURES).find(([, first]) => data[0] === first)?.[0];

interface Picture {
  name: string;
  format: string | undefined;
  width?: number;
  height?: number;
  /** PNG bit depth and colour type: two PNGs can still decode to different pixel formats. */
  pngKind?: string;
}

async function pictureSize(data: Uint8Array): Promise<{ width: number; height: number } | undefined> {
  if (typeof createImageBitmap !== 'function') {
    return undefined;
  }
  try {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)]));
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  }
  catch {
    return undefined;
  }
}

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

    const pictures: Picture[] = [];
    for (const file of input) {
      const inputName = tempFile(`.${getFileExtension(file.name) || 'jpg'}`);
      const data = await fetchFile(file);
      assertWhole(file.name, data);
      const format = formatOf(data);
      const size = await pictureSize(data);
      pictures.push({
        name: inputName,
        format,
        width: size?.width,
        height: size?.height,
        pngKind: format === 'png' && data.length > 25 ? `${data[24]}:${data[25]}` : undefined,
      });
      await ffmpeg.writeFile(inputName, data);
    }

    // A filter graph resets setpts on every resolution or pixel-format change, dropping frames, so every picture is
    // normalized to the first one's size and a single RGBA PNG pixel format before the concat demuxer reads them.
    const first = pictures[0]!;
    const uniform = first.width !== undefined
      && pictures.every((p) => p.width === first.width && p.height === first.height && p.format === first.format
        && (first.format !== 'png' || p.pngKind === first.pngKind));
    const mixed = new Set(pictures.map((picture) => picture.format).filter(Boolean)).size > 1;
    for (const picture of pictures) {
      if (uniform) {
        fileNames.push(picture.name);
      }
      else if (first.width !== undefined && first.height !== undefined) {
        const converted = tempFile('.png');
        const fit = `scale=${first.width}:${first.height}:force_original_aspect_ratio=decrease,pad=${first.width}:${first.height}:(ow-iw)/2:(oh-ih)/2:color=black@0,format=rgba`;
        await execEveryInput(ffmpeg, ['-i', picture.name, '-frames:v', '1', '-vf', fit, converted]);
        fileNames.push(converted);
      }
      else if (mixed && picture.format !== 'png') {
        const converted = tempFile('.png');
        await execEveryInput(ffmpeg, ['-i', picture.name, '-frames:v', '1', converted]);
        fileNames.push(converted);
      }
      else {
        fileNames.push(picture.name);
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
