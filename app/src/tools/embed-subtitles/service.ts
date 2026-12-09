// Ported from SnapOtter's embed-subtitles route (AGPL-3.0). The subtitles become a track the player can turn on and off.
import { runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import { InputError, extOf, needVideo, probeMedia, readOutput, stageInput } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';
import { stageSubtitle } from '../_media-b/subtitles';

/** MP4 holds `mov_text` subtitles and MKV holds SRT: the container follows the video's own (MKV for the others). */
export function embedPlan(fileName: string): { ext: '.mp4' | '.mkv'; mime: string; codec: 'mov_text' | 'srt' } {
  return ['.mp4', '.mov', '.m4v'].includes(extOf(fileName)) ? { ext: '.mp4', mime: 'video/mp4', codec: 'mov_text' } : { ext: '.mkv', mime: 'video/x-matroska', codec: 'srt' };
}

export function embedSubtitles(input: File, subtitles: File | undefined, options: { language: string }, run?: FFmpegOptions): Promise<File> {
  if (!subtitles) {
    return Promise.reject(new InputError('subtitle-missing', 'no subtitle file'));
  }
  if (!/^[a-z]{3}$/.test(options.language)) {
    return Promise.reject(new InputError('bad-language', `"${options.language}" is not a three-letter language code`));
  }
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mp4');
    needVideo(await probeMedia(task.ffmpeg, task.tempFile, inName));
    const subName = await stageSubtitle(task, subtitles);
    const plan = embedPlan(input.name);
    const outName = task.tempFile(plan.ext);
    await task.ffmpeg.exec([
      '-fflags', '+genpts',
      '-i', inName,
      '-i', subName,
      '-map', '0:v:0',
      '-map', '0:a?',
      // The new subtitles come first among the subtitle tracks, so the language tag below lands on them.
      '-map', '1:0',
      '-map', '0:s?',
      '-c:v', 'copy',
      '-c:a', 'copy',
      '-c:s', plan.codec,
      '-metadata:s:s:0', `language=${options.language}`,
      outName,
    ]);
    return mediaFile(await readOutput(task, outName), `${baseName(input)}_subs${plan.ext}`, plan.mime);
  }, run);
}
