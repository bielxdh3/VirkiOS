// Ported from SnapOtter's waveform-image route (AGPL-3.0).
import { runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import { hexColor, probeMedia, readOutput, stageInput, needAudio } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export const waveformFilter = (width: number, height: number, colour: string) => `showwavespic=s=${width}x${height}:colors=${colour}`;

export function makeWaveform(input: File, options: { width: number; height: number; color: string }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mp3');
    needAudio(await probeMedia(task.ffmpeg, task.tempFile, inName));
    const outName = task.tempFile('.png');
    await task.ffmpeg.exec(['-i', inName, '-filter_complex', waveformFilter(options.width, options.height, hexColor(options.color, '#4f46e5')), '-frames:v', '1', outName]);
    return mediaFile(await readOutput(task, outName), `${baseName(input)}_waveform.png`, 'image/png');
  }, run);
}
