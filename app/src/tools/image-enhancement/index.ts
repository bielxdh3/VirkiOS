import Sparkles from '~icons/tabler/sparkles';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { enhance } from './service';

export const tool = defineVkTool({
  id: 'image-enhancement',
  template: 'visual',
  category: 'Images',
  icon: Sparkles,
  keywords: ['enhance', 'auto levels', 'white balance', 'fix photo', 'improve', 'melhorar foto', 'níveis automáticos', 'balanço de branco', 'corrigir'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/image-enhancement.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'checkbox', key: 'levels', default: true },
    { kind: 'checkbox', key: 'whiteBalance', default: true },
    { kind: 'range', key: 'intensity', min: 0, max: 100, default: 70 },
  ],
  run: (input, opts) => runPixels(input, (px) => enhance(px, { levels: Boolean(opts.levels), whiteBalance: Boolean(opts.whiteBalance), intensity: num(opts.intensity, 70, 0, 100) }), { suffix: '-enhanced' }),
});
