import FileZip from '~icons/tabler/file-zip';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, VIDEO_ACCEPT, boundedNumber, runMedia } from '../_omni-utils/video-run';
import { compressVideo } from './service';

export const tool = defineVkTool({
  id: 'video-compress',
  template: 'arquivos',
  category: 'Video',
  icon: FileZip,
  keywords: ['video', 'compress', 'comprimir', 'reduzir', 'tamanho'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/compress', license: 'MIT' },
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: MEDIA_ERRORS,
  options: [
    { kind: 'select', key: 'width', values: ['240', '360', '480', '720', '1080'], default: '480' },
    { kind: 'number', key: 'crf', default: 23, min: 0, max: 51, step: 1 },
  ],
  run: async (input, opts, ctx) => runMedia(input.id, () => compressVideo(input.file!, { width: Number(opts.width), crf: boundedNumber(opts.crf, 23, 0, 51) }, ctx)),
});
