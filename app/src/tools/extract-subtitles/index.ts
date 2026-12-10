import Language from '~icons/tabler/language';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT, boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { extractSubtitles } from './service';
import type { SubtitleFormat } from './service';

const FORMATS: SubtitleFormat[] = ['srt', 'vtt', 'ass'];

export const tool = defineVkTool({
  id: 'extract-subtitles',
  template: 'arquivos',
  category: 'Video',
  icon: Language,
  keywords: ['video', 'subtitles', 'extract', 'srt', 'vtt', 'ass', 'mkv', 'legendas', 'extrair'],
  source: snapotter('extract-subtitles'),
  accept: VIDEO_ACCEPT,
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-subtitles', 'no-such-track', 'bitmap-subtitles'],
  options: [
    { kind: 'segmented', key: 'format', values: FORMATS, default: 'srt' },
    { kind: 'number', key: 'track', default: 1, min: 1, max: 99, step: 1 },
  ],
  run: (input, opts, ctx) => runB(input.id, () => extractSubtitles(input.file!, { format: FORMATS.find((f) => f === opts.format) ?? 'srt', track: Math.round(boundedNumber(opts.track, 1, 1, 99)) }, ctx)),
});
