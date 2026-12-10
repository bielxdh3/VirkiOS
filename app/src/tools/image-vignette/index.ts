import Circle from '~icons/tabler/circle-dashed';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { vignette } from './service';

export const tool = defineVkTool({
  id: 'image-vignette',
  template: 'visual',
  category: 'Images',
  icon: Circle,
  keywords: ['vignette', 'darken edges', 'corners', 'vinheta', 'escurecer bordas', 'cantos'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/vignette.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'range', key: 'strength', min: 0.1, max: 1, step: 0.05, default: 0.5 },
    { kind: 'range', key: 'radius', min: 0, max: 100, default: 70 },
    { kind: 'range', key: 'softness', min: 0, max: 100, default: 50 },
  ],
  advanced: [
    {
      group: 'shape',
      icon: Circle,
      options: [
        { kind: 'range', key: 'roundness', min: 0, max: 100, default: 100 },
        { kind: 'range', key: 'centerX', min: 0, max: 100, default: 50 },
        { kind: 'range', key: 'centerY', min: 0, max: 100, default: 50 },
      ],
    },
  ],
  run: (input, opts) =>
    runPixels(input, (px) => vignette(px, {
      strength: num(opts.strength, 0.5, 0.1, 1),
      radius: num(opts.radius, 70, 0, 100),
      softness: num(opts.softness, 50, 0, 100),
      roundness: num(opts.roundness, 100, 0, 100),
      centerX: num(opts.centerX, 50, 0, 100),
      centerY: num(opts.centerY, 50, 0, 100),
    }), { suffix: '-vignette' }),
});
