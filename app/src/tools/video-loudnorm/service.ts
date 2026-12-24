// Ported from SnapOtter's video-loudnorm route (AGPL-3.0). The picture is copied; only the sound is encoded again.
import { runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import { copyPlan, needAudio, probeMedia, readOutput, stageInput } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export const loudnormFilter = (targetLufs: number) => `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11:linear=false`;

export function normalizeVideoAudio(input: File, options: { targetLufs: number }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mp4');
    const info = await probeMedia(task.ffmpeg, task.tempFile, inName);
    needAudio(info);
    const plan = copyPlan(input.name);
    const outName = task.tempFile(plan.ext);
    await task.ffmpeg.exec(['-i', inName, '-c:v', 'copy', '-af', loudnormFilter(options.targetLufs), '-ar', String(info.audio.sampleRate), ...plan.audio, outName]);
    return mediaFile(await readOutput(task, outName), `${baseName(input)}_loudnorm${plan.ext}`, plan.mime);
  }, run);
}
