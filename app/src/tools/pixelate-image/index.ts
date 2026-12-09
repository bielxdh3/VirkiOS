import Grid4x4 from '~icons/tabler/grid-4x4';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { fractionRect, pixelate } from './service';

const AREAS = ['whole', 'selection'] as const;

export const tool = defineVkTool({
  id: 'pixelate-image',
  template: 'visual',
  category: 'Images',
  icon: Grid4x4,
  keywords: ['pixelate', 'mosaic', 'censor', 'hide', 'blur area', 'pixelar', 'mosaico', 'censurar', 'esconder'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/pixelate.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  visual: { crop: true },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'segmented', key: 'area', values: [...AREAS], default: 'whole' },
    { kind: 'range', key: 'blockSize', min: 2, max: 128, default: 12 },
  ],
  run: (input, opts) =>
    runPixels(input, (px) => pixelate(px, num(opts.blockSize, 12, 2, 128), pick(opts.area, AREAS) === 'selection' && input.crop ? fractionRect(px, input.crop) : undefined), { suffix: '-pixelated' }),
});
