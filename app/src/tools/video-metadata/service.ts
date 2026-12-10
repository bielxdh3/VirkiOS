// Ported from SnapOtter's video-metadata route (AGPL-3.0). Nothing is encoded again; the "bitexact" flags also keep the
// muxer from writing its own "encoder" tag back.
import { runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import { copyPlan, needVideo, probeMedia, readOutput, stageInput } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export const CLEAN_ARGS = ['-map', '0:v', '-map', '0:a?', '-map', '0:s?', '-map_metadata', '-1', '-map_metadata:s:v', '-1', '-map_metadata:s:a', '-1', '-map_metadata:s:s', '-1', '-map_chapters', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact', '-c', 'copy'];

export function cleanVideoMetadata(input: File, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mp4');
    needVideo(await probeMedia(task.ffmpeg, task.tempFile, inName));
    const plan = copyPlan(input.name);
    const outName = task.tempFile(plan.ext);
    await task.ffmpeg.exec(['-i', inName, ...CLEAN_ARGS, outName]);
    return mediaFile(await readOutput(task, outName), `${baseName(input)}_clean${plan.ext}`, plan.mime);
  }, run);
}
