import FlipHorizontal from '~icons/tabler/flip-horizontal';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, VIDEO_ACCEPT, runMedia } from '../_omni-utils/video-run';
import { flipVideo } from './service';
import type { FlipOrientation } from './service';

export const tool = defineVkTool({
  id: 'video-flip',
  template: 'arquivos',
  category: 'Video',
  icon: FlipHorizontal,
  keywords: ['video', 'flip', 'espelhar', 'inverter', 'virar'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/flip', license: 'MIT' },
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: MEDIA_ERRORS,
  options: [{ kind: 'segmented', key: 'orientation', values: ['horizontal', 'vertical'], default: 'horizontal' }],
  run: async (input, opts, ctx) => runMedia(input.id, () => flipVideo(input.file!, opts.orientation as FlipOrientation, ctx)),
});
