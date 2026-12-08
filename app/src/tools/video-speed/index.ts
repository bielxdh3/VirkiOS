import PlayerTrackNext from '~icons/tabler/player-track-next';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, VIDEO_ACCEPT, boundedNumber, runMedia } from '../_omni-utils/video-run';
import { changeVideoSpeed } from './service';

export const tool = defineVkTool({
  id: 'video-speed',
  template: 'arquivos',
  category: 'Video',
  icon: PlayerTrackNext,
  keywords: ['video', 'speed', 'velocidade', 'acelerar', 'câmera lenta'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/change-speed', license: 'MIT' },
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: MEDIA_ERRORS,
  options: [{ kind: 'number', key: 'speed', default: 2, min: 0.25, max: 4, step: 0.25, unit: 'x' }],
  run: async (input, opts, ctx) => runMedia(input.id, () => changeVideoSpeed(input.file!, { speed: boundedNumber(opts.speed, 2, 0.25, 4) }, ctx)),
});
