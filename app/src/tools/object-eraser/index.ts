import Eraser from '~icons/tabler/eraser';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num } from '../_image-gaps/options';
import { runPixels } from '../_image-gaps/raster';
import { areaFits, blendResult, buildInputs, outputToPixels, planWindow } from './service';
import type { Rect } from './service';

class NoArea extends Error {}
class AreaTooBig extends Error {}

export const tool = defineVkTool({
  id: 'object-eraser',
  template: 'visual',
  category: 'Images',
  icon: Eraser,
  keywords: ['object eraser', 'remove object', 'inpaint', 'lama', 'cleanup', 'apagar objeto', 'remover objeto', 'tirar pessoa', 'limpar foto'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/erase-object.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  visual: { crop: true },
  errors: ['unreadable', 'no-area', 'area-too-big', 'model-failed'],
  options: [
    { kind: 'range', key: 'grow', min: 0, max: 40, default: 8 },
    { kind: 'range', key: 'feather', min: 0, max: 40, default: 6 },
  ],
  run: async (input, opts, ctx) => {
    try {
      return await runPixels(input, async (src) => {
        if (!input.crop) {
          throw new NoArea();
        }
        const area: Rect = {
          x: Math.round(input.crop.x * src.width),
          y: Math.round(input.crop.y * src.height),
          width: Math.max(1, Math.round(input.crop.w * src.width)),
          height: Math.max(1, Math.round(input.crop.h * src.height)),
        };
        const settings = { grow: num(opts.grow, 8, 0, 40), feather: num(opts.feather, 6, 0, 40) };
        const window = planWindow(src.width, src.height, area);
        if (!areaFits(window, area)) {
          throw new AreaTooBig();
        }
        const { image, mask } = buildInputs(src, window, area, settings);
        const output = await (await import('./model')).eraseWindow(image, mask, (fraction) => ctx.progress(fraction * 0.8), ctx.signal);
        return blendResult(src, window, area, outputToPixels(output), settings);
      }, { suffix: '-erased' });
    }
    catch (error) {
      if (error instanceof AreaTooBig) {
        return { id: input.id, status: 'error', error: { code: 'area-too-big' } };
      }
      if (error instanceof NoArea) {
        return { id: input.id, status: 'error', error: { code: 'no-area' } };
      }
      return { id: input.id, status: 'error', error: { code: 'model-failed', details: String(error) } };
    }
  },
});
