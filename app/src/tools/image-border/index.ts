import BorderOuter from '~icons/tabler/border-outer';
import Shadow from '~icons/tabler/shadow';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, text } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { addBorder } from './service';

export const tool = defineVkTool({
  id: 'image-border',
  template: 'visual',
  category: 'Images',
  icon: BorderOuter,
  keywords: ['border', 'frame', 'rounded corners', 'shadow', 'borda', 'moldura', 'cantos arredondados', 'sombra'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/border.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'range', key: 'borderWidth', min: 0, max: 200, default: 20 },
    { kind: 'color', key: 'borderColor', default: '#ffffff' },
    { kind: 'range', key: 'cornerRadius', min: 0, max: 400, default: 0 },
    { kind: 'checkbox', key: 'shadow', default: false },
  ],
  advanced: [
    {
      group: 'shadow',
      icon: Shadow,
      options: [
        { kind: 'range', key: 'shadowBlur', min: 1, max: 100, default: 15 },
        { kind: 'range', key: 'shadowOffsetX', min: -50, max: 50, default: 0 },
        { kind: 'range', key: 'shadowOffsetY', min: -50, max: 50, default: 5 },
        { kind: 'range', key: 'shadowOpacity', min: 0, max: 100, default: 40 },
      ],
    },
  ],
  run: (input, opts) =>
    runPixels(input, (px) => addBorder(px, {
      borderWidth: num(opts.borderWidth, 20, 0, 200),
      borderColor: text(opts.borderColor, '#ffffff'),
      cornerRadius: num(opts.cornerRadius, 0, 0, 400),
      shadow: Boolean(opts.shadow),
      shadowBlur: num(opts.shadowBlur, 15, 1, 100),
      shadowOffsetX: num(opts.shadowOffsetX, 0, -50, 50),
      shadowOffsetY: num(opts.shadowOffsetY, 5, -50, 50),
      shadowOpacity: num(opts.shadowOpacity, 40, 0, 100),
    }), { suffix: '-border', mime: opts.cornerRadius || opts.shadow ? 'image/png' : undefined }),
});
