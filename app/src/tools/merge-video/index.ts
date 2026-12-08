import ArrowsJoin from '~icons/tabler/arrows-join';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, VIDEO_ACCEPT, runMedia } from '../_omni-utils/video-run';
import { mergeVideos } from './service';

export const tool = defineVkTool({
  id: 'merge-video',
  template: 'juntar',
  category: 'Video',
  icon: ArrowsJoin,
  keywords: ['video', 'merge', 'juntar', 'unir', 'concatenar'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/merge-video', license: 'MIT' },
  accept: VIDEO_ACCEPT,
  engine: 'ffmpeg',
  errors: MEDIA_ERRORS,
  options: [],
  run: async (input, _opts, ctx) => runMedia(input.id, () => mergeVideos(input.files!, ctx)),
});
