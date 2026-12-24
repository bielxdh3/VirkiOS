// Copied from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/converters/video-to-gif/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export type Quality = 'low' | 'mid' | 'high' | 'ultra';

export const GIF_PRESETS: Record<Quality, { fps: string; scale: string }> = {
  low: { fps: '5', scale: '240:-1:flags=bilinear' },
  mid: { fps: '10', scale: '320:-1:flags=bicubic' },
  high: { fps: '15', scale: '480:-1:flags=lanczos' },
  ultra: { fps: '15', scale: '640:-1:flags=lanczos' },
};

export function videoToGif(input: File, options: { quality: Quality; start: number; end?: number }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const fileName = tempFile('.mp4');
    const outputName = tempFile('.gif');
    const paletteName = tempFile('.png');

    const { start, end, quality } = options;
    const { fps, scale } = GIF_PRESETS[quality];

    // Read options of the video: as output options they also dropped the single palette picture of a later start.
    const period = ['-ss', start.toString(), ...(end === undefined ? [] : ['-to', end.toString()])];

    await ffmpeg.writeFile(fileName, await fetchFile(input));

    await ffmpeg.exec([...period, '-i', fileName, '-vf', `fps=${fps},scale=${scale},palettegen`, paletteName]);

    await ffmpeg.exec([...period, '-i', fileName, '-i', paletteName, '-filter_complex', `fps=${fps},scale=${scale}[x];[x][1:v]paletteuse`, '-fps_mode', 'cfr', outputName]);

    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input)}.gif`, 'image/gif');
  }, run);
}
