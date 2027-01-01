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
  normalized: boolean;
}

async function browserPicture(data: Uint8Array, target?: { width: number; height: number }): Promise<{ width: number; height: number; png?: Uint8Array } | undefined> {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
    return undefined;
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([new Uint8Array(data)]));
  }
  catch {
    return undefined;
  }
  try {
    const width = target?.width ?? bitmap.width;
    const height = target?.height ?? bitmap.height;
    const scale = Math.min(width / bitmap.width, height / bitmap.height);
    const drawWidth = Math.max(1, Math.round(bitmap.width * scale));
    const drawHeight = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) {
      return { width, height };
    }
    // GIF output is opaque (ffmpeg's fixed palette discards alpha), so letterbox borders and transparent areas are
    // declared black here instead of depending on whatever RGB sits under transparent canvas pixels.
    context.fillStyle = '#000000';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, Math.floor((width - drawWidth) / 2), Math.floor((height - drawHeight) / 2), drawWidth, drawHeight);
    const png = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
    return { width, height, png };
  }
  catch {
    return { width: bitmap.width, height: bitmap.height };
  }
  finally {
    bitmap.close();
  }
}

export function imagesToGif(
  input: File[],
  { frameRateMode, frameRateValue }: { frameRateMode: 'fps' | 'delay'; frameRateValue: number },
  run?: FFmpegOptions,
): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const listName = tempFile('.txt');
    const outputName = tempFile('.gif');

    const durationSeconds = frameRateMode === 'fps' ? 1 / frameRateValue : frameRateValue / 1000;

    // A filter graph resets setpts on every resolution or pixel-format change, dropping frames. Two files with the same
    // size and encoder can still decode to different pixel formats (greyscale or 4:4:4 JPEG, WebP alpha, PNG tRNS),
    // and EXIF rotation can make the shown size differ from the decoded size. The browser therefore draws every
    // picture onto an opaque black RGBA canvas of the first picture's shown size and encodes a PNG, giving ffmpeg
    // uniform inputs.
    const pictures: Picture[] = [];
    let target: { width: number; height: number } | undefined;
    for (const file of input) {
      const data = await fetchFile(file);
      assertWhole(file.name, data);
      const format = formatOf(data);
      const browser = await browserPicture(data, target);
      if (browser) {
        target ??= { width: browser.width, height: browser.height };
        if (browser.png) {
          const converted = tempFile('.png');
          await ffmpeg.writeFile(converted, browser.png);
          // The browser writes PNG even when only one picture failed canvas decoding, so a raw fallback picture
          // must be converted when its original format differs from the normalized PNG containers.
          pictures.push({ name: converted, format: 'png', normalized: true });
          continue;
        }
      }
      const inputName = tempFile(`.${getFileExtension(file.name) || 'jpg'}`);
      await ffmpeg.writeFile(inputName, data);
      pictures.push({ name: inputName, format, normalized: false });
    }

    // Unit tests and old browsers without canvas decoding fall back to ffmpeg, converting mixed formats to PNG.
    const mixed = new Set(pictures.map((picture) => picture.format).filter(Boolean)).size > 1;
    const hasNormalized = pictures.some((picture) => picture.normalized);
    const fileNames: string[] = [];
    for (const picture of pictures) {
      if (!picture.normalized && (mixed || hasNormalized) && picture.format !== 'png') {
        const converted = tempFile('.png');
        await execEveryInput(ffmpeg, ['-noautorotate', '-i', picture.name, '-frames:v', '1', converted]);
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
