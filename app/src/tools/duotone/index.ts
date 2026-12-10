import Contrast2 from '~icons/tabler/contrast-2';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, text } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { duotone } from './service';

export const tool = defineVkTool({
  id: 'duotone',
  template: 'visual',
  category: 'Images',
  icon: Contrast2,
  keywords: ['duotone', 'two colors', 'gradient map', 'duas cores', 'efeito', 'mapa de degradê'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/duotone.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'color', key: 'shadowColor', default: '#1a1a6e' },
    { kind: 'color', key: 'highlightColor', default: '#ffb347' },
    { kind: 'range', key: 'intensity', min: 0, max: 100, default: 100 },
  ],
  run: (input, opts) => runPixels(input, (px) => duotone(px, text(opts.shadowColor, '#1a1a6e'), text(opts.highlightColor, '#ffb347'), num(opts.intensity, 100, 0, 100)), { suffix: '-duotone' }),
});
