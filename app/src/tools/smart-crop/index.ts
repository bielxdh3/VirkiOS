import Crop from '~icons/tabler/crop';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { smartCrop } from './service';

const RATIOS = ['1x1', '4x3', '3x2', '16x9', '4x5', '3x4', '2x3', '9x16', 'custom'] as const;

export const tool = defineVkTool({
  id: 'smart-crop',
  template: 'visual',
  category: 'Images',
  icon: Crop,
  keywords: ['smart crop', 'auto crop', 'focus', 'thumbnail', 'aspect ratio', 'recorte inteligente', 'recorte automático', 'miniatura', 'proporção'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/smart-crop.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'select', key: 'ratio', values: [...RATIOS], default: '1x1' },
    { kind: 'number', key: 'outputWidth', unit: 'px', min: 0, max: 8000, default: 0 },
  ],
  advanced: [
    {
      group: 'custom',
      icon: Crop,
      options: [
        { kind: 'number', key: 'ratioW', min: 1, max: 100, default: 1 },
        { kind: 'number', key: 'ratioH', min: 1, max: 100, default: 1 },
      ],
    },
  ],
  run: (input, opts) => {
    const ratio = pick(opts.ratio, RATIOS);
    const [rw, rh] = ratio === 'custom' ? [num(opts.ratioW, 1, 1, 100), num(opts.ratioH, 1, 1, 100)] : ratio.split('x').map(Number);
    return runPixels(input, (px) => smartCrop(px, rw, rh, num(opts.outputWidth, 0, 0, 8000)), { suffix: '-smart' });
  },
});
