import FileText from '~icons/tabler/file-text';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { embedSubtitles } from './service';

export const tool = defineVkTool({
  id: 'embed-subtitles',
  template: 'arquivos',
  category: 'Video',
  icon: FileText,
  keywords: ['video', 'subtitles', 'embed', 'soft subtitles', 'srt', 'vtt', 'mkv', 'mp4', 'legendas', 'faixa de legenda'],
  source: snapotter('embed-subtitles'),
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video', 'subtitle-missing', 'bad-language'],
  options: [
    { kind: 'secondFile', key: 'subtitles', accept: '.srt,.vtt,.ass,.ssa' },
    { kind: 'text', key: 'language', default: 'eng' },
  ],
  run: (input, opts, ctx) => runB(input.id, () => embedSubtitles(input.file!, opts.subtitles instanceof File ? opts.subtitles : undefined, { language: (typeof opts.language === 'string' ? opts.language : 'eng').trim().toLowerCase() }, ctx)),
});
