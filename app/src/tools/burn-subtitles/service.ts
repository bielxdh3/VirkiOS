// Ported from SnapOtter's burn-subtitles route (AGPL-3.0). The font is Roboto, which Virki already ships.
import { InputError, openFontDir, runVideoFilter, videoFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';
import { stageSubtitle } from '../_media-b/subtitles';

export const subtitlesFilter = (subtitleFile: string, fontsDir: string, family: string, fontSize: number) =>
  videoFilter(`subtitles=${subtitleFile}:fontsdir=${fontsDir}:force_style='FontName=${family},FontSize=${fontSize}'`);

export function burnSubtitles(input: File, subtitles: File | undefined, options: { fontSize: number }, run?: FFmpegOptions): Promise<File> {
  if (!subtitles) {
    return Promise.reject(new InputError('subtitle-missing', 'no subtitle file'));
  }
  return runVideoFilter(input, run, 'subtitled', async ({ task }) => {
    const file = await stageSubtitle(task, subtitles);
    const fonts = await openFontDir(task);
    return { filter: subtitlesFilter(file, fonts.dir, fonts.family, options.fontSize), cleanup: fonts.close };
  });
}
