import Eye from '~icons/tabler/eye';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { pick } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { SIMULATIONS, simulateColorBlindness } from './service';

export const tool = defineVkTool({
  id: 'color-blindness-simulator',
  template: 'visual',
  category: 'Images',
  icon: Eye,
  keywords: ['color blindness', 'colour blind', 'protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia', 'daltonismo', 'acessibilidade', 'cegueira de cores'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/color-blindness.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [{ kind: 'select', key: 'simulationType', values: SIMULATIONS, default: 'deuteranomaly' }],
  run: (input, opts) => runPixels(input, (px) => simulateColorBlindness(px, pick(opts.simulationType, SIMULATIONS)), { suffix: `-${pick(opts.simulationType, SIMULATIONS)}` }),
});
