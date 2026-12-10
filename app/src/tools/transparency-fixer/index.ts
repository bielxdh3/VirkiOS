import Eraser from '~icons/tabler/eraser';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { fixTransparency } from './service';

export const tool = defineVkTool({
  id: 'transparency-fixer',
  template: 'visual',
  category: 'Images',
  icon: Eraser,
  keywords: ['transparency', 'halo', 'fringe', 'defringe', 'cutout', 'edges', 'png', 'transparência', 'borda branca', 'recorte', 'contorno'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/transparency-fixer.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [{ kind: 'range', key: 'defringe', min: 0, max: 100, default: 30 }],
  run: (input, opts) => runPixels(input, (px) => fixTransparency(px, num(opts.defringe, 30, 0, 100)), { suffix: '-fixed', mime: 'image/png' }),
});
