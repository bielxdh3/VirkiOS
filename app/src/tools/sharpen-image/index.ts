import Focus2 from '~icons/tabler/focus-2';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { sharpen } from './service';

export const tool = defineVkTool({
  id: 'sharpen-image',
  template: 'visual',
  category: 'Images',
  icon: Focus2,
  keywords: ['sharpen', 'unsharp mask', 'focus', 'blur', 'nitidez', 'foco', 'afiar', 'desfoque'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/sharpening.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'segmented', key: 'method', values: ['unsharp-mask', 'high-pass'], default: 'unsharp-mask' },
    { kind: 'range', key: 'amount', min: 0, max: 500, step: 10, default: 100 },
    { kind: 'range', key: 'radius', min: 0.5, max: 5, step: 0.1, default: 1 },
    { kind: 'range', key: 'threshold', min: 0, max: 100, default: 0 },
    { kind: 'range', key: 'strength', min: 0, max: 100, default: 50 },
    { kind: 'segmented', key: 'kernelSize', values: ['3', '5'], default: '3' },
  ],
  run: (input, opts) =>
    runPixels(input, (px) => sharpen(px, {
      method: pick(opts.method, ['unsharp-mask', 'high-pass'] as const),
      amount: num(opts.amount, 100, 0, 500),
      radius: num(opts.radius, 1, 0.5, 5),
      threshold: num(opts.threshold, 0, 0, 255),
      strength: num(opts.strength, 50, 0, 100),
      kernelSize: opts.kernelSize === '5' ? 5 : 3,
    }), { suffix: '-sharp' }),
});
