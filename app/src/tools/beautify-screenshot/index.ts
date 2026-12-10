import Photo from '~icons/tabler/photo-star';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick, text } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { beautify, PRESETS } from './service';

const PRESET_NAMES = [...Object.keys(PRESETS), 'custom'];

export const tool = defineVkTool({
  id: 'beautify-screenshot',
  template: 'visual',
  category: 'Images',
  icon: Photo,
  keywords: ['beautify', 'screenshot', 'mockup', 'gradient background', 'shadow', 'embelezar', 'captura de tela', 'fundo degradê', 'sombra', 'print'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/beautify.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'select', key: 'preset', values: PRESET_NAMES, default: 'ocean' },
    { kind: 'range', key: 'padding', min: 0, max: 40, default: 12 },
    { kind: 'range', key: 'cornerRadius', min: 0, max: 30, default: 4 },
    { kind: 'checkbox', key: 'shadow', default: true },
  ],
  advanced: [
    {
      group: 'background',
      icon: Photo,
      options: [
        { kind: 'color', key: 'colorA', default: '#ff7e5f' },
        { kind: 'color', key: 'colorB', default: '#6a5acd' },
        { kind: 'range', key: 'angle', min: 0, max: 360, default: 135 },
      ],
    },
  ],
  run: (input, opts) =>
    runPixels(input, (px) => beautify(px, {
      preset: pick(opts.preset, PRESET_NAMES),
      colorA: text(opts.colorA, '#ff7e5f'),
      colorB: text(opts.colorB, '#6a5acd'),
      angle: num(opts.angle, 135, 0, 360),
      padding: num(opts.padding, 12, 0, 40),
      cornerRadius: num(opts.cornerRadius, 4, 0, 30),
      shadow: Boolean(opts.shadow),
    }), { suffix: '-beautified', mime: 'image/png' }),
});
