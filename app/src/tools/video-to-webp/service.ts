// Ported from SnapOtter's video-to-webp route (AGPL-3.0); the encoder is libwebp_anim, the one that writes animations.
import { runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import { needVideo, probeMedia, readOutput, stageInput } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export interface WebpOptions {
  fps: number;
  width: number;
  quality: number;
  loop: boolean;
}

export const webpFilter = (fps: number, width: number) => `fps=${fps},scale=${width}:-2:flags=lanczos`;

export function videoToWebp(input: File, options: WebpOptions, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mp4');
    needVideo(await probeMedia(task.ffmpeg, task.tempFile, inName));
    const outName = task.tempFile('.webp');
    await task.ffmpeg.exec([
      '-i', inName,
      '-vf', webpFilter(options.fps, options.width),
      '-c:v', 'libwebp_anim',
      '-quality', String(options.quality),
      '-loop', options.loop ? '0' : '1',
      '-an',
      '-fps_mode', 'vfr',
      outName,
    ]);
    return mediaFile(await readOutput(task, outName), `${baseName(input)}.webp`, 'image/webp');
  }, run);
}
