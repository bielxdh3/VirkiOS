import BrandSpeedtest from '~icons/tabler/brand-speedtest';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, boundedNumber, runMedia } from '../_omni-utils/video-run';
import { changeGifSpeed } from './service';

export const tool = defineVkTool({
  id: 'gif-speed',
  template: 'arquivos',
  category: 'Video',
  icon: BrandSpeedtest,
  keywords: ['gif', 'speed', 'velocidade', 'animação'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/gif/change-speed', license: 'MIT' },
  accept: { mime: ['image/gif'], ext: ['.gif'] },
  preview: 'image',
  engine: 'ffmpeg',
  errors: MEDIA_ERRORS,
  options: [{ kind: 'number', key: 'speed', default: 2, min: 0.25, max: 4, step: 0.25, unit: 'x' }],
  run: async (input, opts, ctx) => runMedia(input.id, () => changeGifSpeed(input.file!, { speed: boundedNumber(opts.speed, 2, 0.25, 4) }, ctx)),
});
