import Adjustments from '~icons/tabler/adjustments-horizontal';
import Palette from '~icons/tabler/palette';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { adjustColors } from './service';
import type { AdjustOptions } from './service';


export const tool = defineVkTool({
  id: 'adjust-colors',
  template: 'visual',
  category: 'Images',
  icon: Adjustments,
  keywords: ['brightness', 'contrast', 'saturation', 'hue', 'sepia', 'color', 'brilho', 'contraste', 'saturação', 'matiz', 'cor', 'ajustar'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/adjust-colors.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'range', key: 'brightness', min: -100, max: 100, default: 0 },
    { kind: 'range', key: 'contrast', min: -100, max: 100, default: 0 },
    { kind: 'range', key: 'saturation', min: -100, max: 100, default: 0 },
    { kind: 'range', key: 'hue', min: -180, max: 180, default: 0 },
    { kind: 'segmented', key: 'effect', values: ['none', 'grayscale', 'sepia', 'invert'], default: 'none' },
  ],
  advanced: [
    {
      group: 'light',
      icon: Adjustments,
      options: [
        { kind: 'range', key: 'exposure', min: -100, max: 100, default: 0 },
        { kind: 'range', key: 'temperature', min: -100, max: 100, default: 0 },
        { kind: 'range', key: 'tint', min: -100, max: 100, default: 0 },
      ],
    },
    {
      group: 'channels',
      icon: Palette,
      options: [
        { kind: 'range', key: 'red', min: 0, max: 200, default: 100 },
        { kind: 'range', key: 'green', min: 0, max: 200, default: 100 },
        { kind: 'range', key: 'blue', min: 0, max: 200, default: 100 },
      ],
    },
  ],
  run: (input, opts) => {
    const settings: AdjustOptions = {
      brightness: num(opts.brightness, 0),
      contrast: num(opts.contrast, 0),
      exposure: num(opts.exposure, 0),
      saturation: num(opts.saturation, 0),
      temperature: num(opts.temperature, 0),
      tint: num(opts.tint, 0),
      hue: num(opts.hue, 0),
      red: num(opts.red, 100),
      green: num(opts.green, 100),
      blue: num(opts.blue, 100),
      effect: opts.effect as AdjustOptions['effect'],
    };
    return runPixels(input, (px) => adjustColors(px, settings), { suffix: '-adjusted' });
  },
});
