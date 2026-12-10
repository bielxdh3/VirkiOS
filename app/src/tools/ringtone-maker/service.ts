// Ported from SnapOtter's ringtone-maker route (AGPL-3.0); the fades, the MP3 output and "both" are new.
import { zipSync } from 'fflate';
import { runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import { InputError, fixedPlan, probeMedia, readOutput, seconds, stageInput } from '../_media-b/media';
import type { AudioPlan, FFmpegOptions } from '../_media-b/media';

export type RingtoneFormat = 'm4r' | 'mp3' | 'both';

const M4R = fixedPlan('.m4r', 'audio/mp4', ['-c:a', 'aac', '-b:a', '192k', '-f', 'ipod']);
const MP3 = fixedPlan('.mp3', 'audio/mpeg', ['-c:a', 'libmp3lame', '-b:a', '192k']);
const FADE_S = 0.5;

/** The `afade` chain of a clip of `lengthS` seconds (empty for a clip too short to fade). */
export function ringtoneFade(lengthS: number): string | undefined {
  const d = Math.min(FADE_S, lengthS / 2);
  return d > 0.05 ? `afade=t=in:st=0:d=${seconds(d)},afade=t=out:st=${seconds(lengthS - d)}:d=${seconds(d)}` : undefined;
}

export function makeRingtone(input: File, options: { startS: number; durationS: number; fade: boolean; format: RingtoneFormat }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mp3');
    const info = await probeMedia(task.ffmpeg, task.tempFile, inName);
    if (!info.audio) {
      throw new InputError('no-audio', 'the file has no audio track');
    }
    if (info.durationS !== null && options.startS >= info.durationS) {
      throw new InputError('start-too-late', 'the start is after the end of the audio');
    }
    const lengthS = info.durationS === null ? options.durationS : Math.min(options.durationS, info.durationS - options.startS);
    const fade = options.fade ? ringtoneFade(lengthS) : undefined;

    const make = async (plan: AudioPlan) => {
      const outName = task.tempFile(plan.ext);
      await task.ffmpeg.exec(['-ss', seconds(options.startS), '-t', seconds(options.durationS), '-i', inName, '-vn', ...(fade ? ['-af', fade] : []), ...plan.args, outName]);
      return { plan, data: await readOutput(task, outName) };
    };
    const plans = options.format === 'both' ? [M4R, MP3] : [options.format === 'mp3' ? MP3 : M4R];
    const made = [];
    for (const plan of plans) {
      made.push(await make(plan));
    }
    if (made.length === 1) {
      return mediaFile(made[0].data, `${baseName(input)}${made[0].plan.ext}`, made[0].plan.mime);
    }
    return mediaFile(zipSync(Object.fromEntries(made.map((m) => [`${baseName(input)}${m.plan.ext}`, m.data])), { level: 0 }), `${baseName(input)}_ringtone.zip`, 'application/zip');
  }, run);
}
