// Ported from SnapOtter's images-to-video route (AGPL-3.0): the sizes, the scaling and padding of each picture and the
// concat. The fade is new. SnapOtter decodes every picture with sharp first; ffmpeg reads PNG, JPEG and WebP itself.
import { MediaUnreadableError, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { mediaFile } from '../_omni-utils/video-run';
import { InputError, readOutput, seconds, stageInput, videoPlan } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export const RESOLUTIONS = { '1080p': { w: 1920, h: 1080 }, '720p': { w: 1280, h: 720 }, square: { w: 1080, h: 1080 } } as const;
export type Resolution = keyof typeof RESOLUTIONS;
export const FADE_S = 0.5;

export interface SlideshowOptions {
  secondsPerImage: number;
  resolution: Resolution;
  fps: number;
  fade: boolean;
}

function ensureReadableImage(file: File): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new MediaUnreadableError(`${file.name}: not a readable picture`));
    };
    image.src = url;
  });
}

/** One filter chain per picture (fitted into the frame, with bars), joined by `concat`. */
export function slideshowGraph(count: number, o: SlideshowOptions): string {
  const { w, h } = RESOLUTIONS[o.resolution];
  const fade = Math.min(FADE_S, o.secondsPerImage / 2);
  const chains = Array.from({ length: count }, (_, i) => {
    const steps = [`scale=${w}:${h}:force_original_aspect_ratio=decrease`, `pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2`, 'setsar=1', 'format=yuv420p'];
    if (o.fade) {
      steps.push(`fade=t=in:st=0:d=${seconds(fade)}`, `fade=t=out:st=${seconds(o.secondsPerImage - fade)}:d=${seconds(fade)}`);
    }
    return `[${i}:v]${steps.join(',')}[v${i}]`;
  });
  return `${chains.join(';')};${Array.from({ length: count }, (_, i) => `[v${i}]`).join('')}concat=n=${count}:v=1:a=0[v]`;
}

export async function imagesToVideo(images: File[], options: SlideshowOptions, run?: FFmpegOptions): Promise<File> {
  if (!images.length) {
    throw new InputError('no-images', 'no pictures');
  }
  for (const image of images) {
    await ensureReadableImage(image);
  }
  return runFFmpegTask(async (task) => {
    const names: string[] = [];
    for (const image of images) {
      names.push(await stageInput(task, image, '.png'));
    }
    const plan = videoPlan('slideshow.mp4');
    const outName = task.tempFile(plan.ext);
    await task.ffmpeg.exec([
      ...names.flatMap((name) => ['-framerate', String(options.fps), '-loop', '1', '-t', seconds(options.secondsPerImage), '-i', name]),
      '-filter_complex', slideshowGraph(names.length, options),
      '-map', '[v]',
      '-r', String(options.fps),
      ...plan.video,
      ...plan.mux,
      outName,
    ]);
    return mediaFile(await readOutput(task, outName), 'slideshow.mp4', plan.mime);
  }, run);
}

