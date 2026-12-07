import PhotoVideo from '~icons/tabler/photo-video';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, boundedNumber, runMedia } from '../_omni-utils/video-run';
import { imagesToGif } from './service';

export const tool = defineVkTool({
  id: 'images-to-gif',
  template: 'juntar',
  category: 'Video',
  icon: PhotoVideo,
  keywords: ['gif', 'imagens', 'images', 'animação', 'fotos'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/gif/images-to-gif', license: 'MIT' },
  accept: { mime: ['image/png', 'image/jpeg', 'image/webp'], ext: ['.png', '.jpg', '.jpeg', '.webp'] },
  engine: 'ffmpeg',
  errors: MEDIA_ERRORS,
  options: [
    { kind: 'segmented', key: 'frameRateMode', values: ['fps', 'delay'], default: 'fps' },
    { kind: 'number', key: 'frameRateValue', default: 10, min: 1, max: 10000 },
  ],
  run: async (input, opts, ctx) => {
    const frameRateMode = opts.frameRateMode === 'delay' ? 'delay' : 'fps';
    // The original's limits: 1 to 60 frames per second, or 50 to 10000 ms per picture.
    const [min, max] = frameRateMode === 'fps' ? [1, 60] : [50, 10000];
    const frameRateValue = boundedNumber(opts.frameRateValue, 10, min, max);
    return runMedia(input.id, () => imagesToGif(input.files!, { frameRateMode, frameRateValue }, ctx));
  },
});
