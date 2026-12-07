import Cut from '~icons/tabler/cut';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, VIDEO_ACCEPT, failure, parseTimeRange, runMedia } from '../_omni-utils/video-run';
import { trimVideo } from './service';

export const tool = defineVkTool({
  id: 'video-trim',
  template: 'arquivos',
  category: 'Video',
  icon: Cut,
  keywords: ['video', 'trim', 'cortar', 'aparar', 'trecho'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/trim', license: 'MIT' },
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_ERRORS, 'time-range'],
  options: [{ kind: 'timeRange', key: 'range', default: '0 - 100' }],
  run: async (input, opts, ctx) => {
    const range = parseTimeRange(opts.range);
    return range ? runMedia(input.id, () => trimVideo(input.file!, range, ctx)) : failure(input.id, 'time-range');
  },
});
