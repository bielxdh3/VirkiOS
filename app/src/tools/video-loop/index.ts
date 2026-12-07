import Repeat from '~icons/tabler/repeat';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, VIDEO_ACCEPT, boundedNumber, runMedia } from '../_omni-utils/video-run';
import { loopVideo } from './service';

export const tool = defineVkTool({
  id: 'video-loop',
  template: 'arquivos',
  category: 'Video',
  icon: Repeat,
  keywords: ['video', 'loop', 'repetir'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/loop', license: 'MIT' },
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: MEDIA_ERRORS,
  options: [{ kind: 'number', key: 'loops', default: 2, min: 1, step: 1 }],
  run: async (input, opts, ctx) => {
    const loops = Math.round(boundedNumber(opts.loops, 2, 1, Number.MAX_SAFE_INTEGER));
    return loops < 2
      ? { id: input.id, status: 'same' }
      : runMedia(input.id, () => loopVideo(input.file!, { loops }, ctx));
  },
});
