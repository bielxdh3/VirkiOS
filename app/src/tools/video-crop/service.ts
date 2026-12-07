// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/crop-video/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import type { JobContext } from '@/virki/kit/job-runner';

export { cropVideo, toPixels };
export type { CropArea };

interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One side of the crop in pixels. H.264 needs even sizes, and the area has to stay inside the picture. */
function side(start: number, length: number, total: number): [number, number] {
  const from = Math.min(total - 2, Math.round((start * total) / 2) * 2);
  const size = Math.min(Math.round(length * total), total - from);
  return [from, Math.max(2, size - (size % 2))];
}

/** The crop box, given as fractions of the picture, in pixels of a video of `size`. */
function toPixels(crop: { x: number; y: number; w: number; h: number }, size: { w: number; h: number }): CropArea {
  const [x, width] = side(crop.x, crop.w, size.w);
  const [y, height] = side(crop.y, crop.h, size.h);
  return { x, y, width, height };
}

async function cropVideo(input: File, area: CropArea, { signal, progress }: Partial<JobContext> = {}): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputName = tempFile('.mp4');
    const outputName = tempFile('.mp4');

    await ffmpeg.writeFile(inputName, await fetchFile(input));
    await ffmpeg.exec(['-i', inputName, '-vf', `crop=${area.width}:${area.height}:${area.x}:${area.y}`, '-c:v', 'libx264', '-preset', 'ultrafast', outputName]);

    const data = await ffmpeg.readFile(outputName);
    return new File([new Uint8Array(data as Uint8Array)], `${input.name.replace(/\.[^/.]+$/, '')}_cropped.mp4`, { type: 'video/mp4' });
  }, { signal, progress });
}
