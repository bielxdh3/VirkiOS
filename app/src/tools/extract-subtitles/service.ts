// Ported from SnapOtter's extract-subtitles route (AGPL-3.0); choosing the track is new.
import { runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import { InputError, probeMedia, readOutput, stageInput } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export type SubtitleFormat = 'srt' | 'vtt' | 'ass';

export const SUBTITLE_MIME: Record<SubtitleFormat, string> = { srt: 'application/x-subrip', vtt: 'text/vtt', ass: 'text/x-ssa' };

/** Subtitle tracks that are pictures: turning them into text would need text recognition. */
const BITMAP_CODECS = ['dvd_subtitle', 'hdmv_pgs_subtitle', 'dvb_subtitle', 'xsub', 'dvb_teletext'];

export function extractSubtitles(input: File, options: { format: SubtitleFormat; track: number }, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mkv');
    const { subtitles } = await probeMedia(task.ffmpeg, task.tempFile, inName);
    if (!subtitles.length) {
      throw new InputError('no-subtitles', 'the file has no subtitle track');
    }
    const track = subtitles[options.track - 1];
    if (!track) {
      throw new InputError('no-such-track', `the file has ${subtitles.length} subtitle track(s)`);
    }
    if (BITMAP_CODECS.includes(track.codec)) {
      throw new InputError('bitmap-subtitles', `track ${options.track} is made of pictures (${track.codec})`);
    }
    const outName = task.tempFile(`.${options.format}`);
    await task.ffmpeg.exec(['-i', inName, '-map', `0:s:${options.track - 1}`, outName]);
    return mediaFile(await readOutput(task, outName), `${baseName(input)}.${options.format}`, SUBTITLE_MIME[options.format]);
  }, run);
}
