import Wand from '~icons/tabler/wand';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { runPixelsOffThread } from '../_image-kit/pixel-client';

const METHODS = ['bilateral', 'median'] as const;

export const tool = defineVkTool({
  id: 'noise-removal',
  template: 'visual',
  category: 'Images',
  icon: Wand,
  keywords: ['noise', 'denoise', 'grain', 'median', 'bilateral', 'smooth', 'ruído', 'granulado', 'remover ruído', 'suavizar'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/noise-removal.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  errors: ['unreadable'],
  options: [
    { kind: 'segmented', key: 'method', values: [...METHODS], default: 'bilateral' },
    { kind: 'range', key: 'strength', min: 0, max: 100, default: 50 },
    { kind: 'range', key: 'detail', min: 0, max: 100, default: 50 },
    { kind: 'range', key: 'colorNoise', min: 0, max: 100, default: 30 },
  ],
  run: (input, opts, ctx) =>
    runPixels(input, (px) => runPixelsOffThread({
      kind: 'noise-removal',
      pixels: px,
      options: {
        method: pick(opts.method, METHODS),
        strength: num(opts.strength, 50, 0, 100),
        detail: num(opts.detail, 50, 0, 100),
        colorNoise: num(opts.colorNoise, 30, 0, 100),
      },
    }, { onProgress: ctx.progress, signal: ctx.signal }), { suffix: '-denoised' }),
});
