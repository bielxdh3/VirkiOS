import Subtitles from '~icons/tabler/subtitles';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT, boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { burnSubtitles } from './service';

export const tool = defineVkTool({
  id: 'burn-subtitles',
  template: 'arquivos',
  category: 'Video',
  icon: Subtitles,
  keywords: ['video', 'subtitles', 'burn', 'hardcode', 'srt', 'vtt', 'ass', 'legendas', 'queimar', 'embutir na imagem'],
  source: snapotter('burn-subtitles'),
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video', 'subtitle-missing'],
  options: [
    { kind: 'secondFile', key: 'subtitles', accept: '.srt,.vtt,.ass,.ssa' },
    { kind: 'number', key: 'fontSize', default: 24, min: 8, max: 72, step: 1, unit: 'px' },
  ],
  run: (input, opts, ctx) => runB(input.id, () => burnSubtitles(input.file!, opts.subtitles instanceof File ? opts.subtitles : undefined, { fontSize: Math.round(boundedNumber(opts.fontSize, 24, 8, 72)) }, ctx)),
});
