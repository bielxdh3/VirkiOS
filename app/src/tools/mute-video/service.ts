// Ported from SnapOtter's mute-video route (AGPL-3.0). The picture is copied, not encoded again.
import { runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import { copyPlan, needVideo, probeMedia, readOutput, stageInput } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export function muteVideo(input: File, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mp4');
    needVideo(await probeMedia(task.ffmpeg, task.tempFile, inName));
    const plan = copyPlan(input.name);
    const outName = task.tempFile(plan.ext);
    await task.ffmpeg.exec(['-i', inName, '-c', 'copy', '-an', outName]);
    return mediaFile(await readOutput(task, outName), `${baseName(input)}_muted${plan.ext}`, plan.mime);
  }, run);
}
