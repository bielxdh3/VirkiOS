import Circle from '~icons/tabler/circle';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick, text } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { shapeCrop } from './service';

const SHAPES = ['circle', 'rounded-square', 'squircle'] as const;

export const tool = defineVkTool({
  id: 'circle-crop',
  template: 'visual',
  category: 'Images',
  icon: Circle,
  keywords: ['circle', 'round', 'rounded corners', 'avatar', 'profile picture', 'squircle', 'círculo', 'redonda', 'cantos arredondados', 'foto de perfil'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/circle-crop.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'segmented', key: 'shape', values: [...SHAPES], default: 'circle' },
    { kind: 'range', key: 'cornerRadius', min: 0, max: 50, default: 25 },
    { kind: 'range', key: 'zoom', min: 1, max: 5, step: 0.1, default: 1 },
    { kind: 'range', key: 'offsetX', min: 0, max: 1, step: 0.05, default: 0.5 },
    { kind: 'range', key: 'offsetY', min: 0, max: 1, step: 0.05, default: 0.5 },
  ],
  advanced: [
    {
      group: 'ring',
      icon: Circle,
      options: [
        { kind: 'range', key: 'borderWidth', min: 0, max: 100, default: 0 },
        { kind: 'color', key: 'borderColor', default: '#ffffff' },
        { kind: 'number', key: 'outputSize', unit: 'px', min: 0, max: 4096, default: 0 },
      ],
    },
  ],
  run: (input, opts) =>
    runPixels(input, (px) => shapeCrop(px, {
      shape: pick(opts.shape, SHAPES),
      cornerRadius: num(opts.cornerRadius, 25, 0, 50),
      zoom: num(opts.zoom, 1, 1, 5),
      offsetX: num(opts.offsetX, 0.5, 0, 1),
      offsetY: num(opts.offsetY, 0.5, 0, 1),
      borderWidth: num(opts.borderWidth, 0, 0, 100),
      borderColor: text(opts.borderColor, '#ffffff'),
      outputSize: num(opts.outputSize, 0, 0, 4096),
    }), { suffix: '-shape', mime: 'image/png' }),
});
