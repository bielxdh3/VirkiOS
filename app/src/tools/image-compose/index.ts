import LayersIntersect from '~icons/tabler/layers-intersect';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick } from '../_image-kit/options';
import { POSITIONS } from '../_image-kit/layout';
import { readPixels, runPixels } from '../_image-kit/raster';
import { BLEND_MODES, composeImages } from './service';

const ALL_POSITIONS = [...POSITIONS, 'custom'] as const;

export const tool = defineVkTool({
  id: 'image-compose',
  template: 'visual',
  category: 'Images',
  icon: LayersIntersect,
  keywords: ['compose', 'overlay', 'combine', 'blend', 'layer', 'sobrepor', 'combinar', 'camada', 'mesclar', 'logo'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/compose.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable', 'overlay-missing', 'overlay-unreadable'],
  options: [
    { kind: 'secondFile', key: 'overlay', accept: 'image/*' },
    { kind: 'select', key: 'position', values: [...ALL_POSITIONS], default: 'center' },
    { kind: 'range', key: 'scale', min: 5, max: 100, default: 40 },
    { kind: 'range', key: 'opacity', min: 0, max: 100, default: 100 },
    { kind: 'select', key: 'blendMode', values: [...BLEND_MODES], default: 'over' },
  ],
  advanced: [
    {
      group: 'place',
      icon: LayersIntersect,
      options: [
        { kind: 'range', key: 'x', min: 0, max: 100, default: 50 },
        { kind: 'range', key: 'y', min: 0, max: 100, default: 50 },
      ],
    },
  ],
  run: async (input, opts) => {
    const overlayFile = opts.overlay;
    if (!(overlayFile instanceof File)) {
      return { id: input.id, status: 'error', error: { code: 'overlay-missing' } };
    }
    let overlay;
    try {
      overlay = await readPixels(overlayFile);
    }
    catch (error) {
      return { id: input.id, status: 'error', error: { code: 'overlay-unreadable', details: String(error) } };
    }
    return runPixels(input, (base) => composeImages(base, overlay, {
      position: pick(opts.position, ALL_POSITIONS),
      x: num(opts.x, 50, 0, 100),
      y: num(opts.y, 50, 0, 100),
      scale: num(opts.scale, 40, 5, 100),
      opacity: num(opts.opacity, 100, 0, 100),
      blendMode: pick(opts.blendMode, BLEND_MODES),
    }), { suffix: '-composed' });
  },
});
