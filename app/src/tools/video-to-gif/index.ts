import Gif from '~icons/tabler/gif';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, VIDEO_ACCEPT, failure, parseTimeRange, runMedia } from '../_omni-utils/video-run';
import { videoToGif } from './service';
import type { Quality } from './service';

export const tool = defineVkTool({
  id: 'video-to-gif',
  template: 'arquivos',
  category: 'Video',
  icon: Gif,
  keywords: ['video', 'gif', 'converter', 'animação', 'mp4 para gif'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/converters/video-to-gif', license: 'MIT' },
  accept: VIDEO_ACCEPT,
  preview: 'image',
  engine: 'ffmpeg',
  errors: [...MEDIA_ERRORS, 'time-range'],
  options: [
    { kind: 'select', key: 'quality', values: ['low', 'mid', 'high', 'ultra'], default: 'mid' },
    { kind: 'timeRange', key: 'range', default: '0 - 100' },
  ],
  run: async (input, opts, ctx) => {
    const range = parseTimeRange(opts.range);
    return range
      ? runMedia(input.id, () => videoToGif(input.file!, { ...range, quality: opts.quality as Quality }, ctx))
      : failure(input.id, 'time-range');
  },
});
