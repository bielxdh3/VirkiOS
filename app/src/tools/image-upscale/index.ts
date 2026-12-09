import PhotoUp from '~icons/tabler/photo-up';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { pick } from '../_image-ai/options';
import { runPixels } from '../_image-ai/raster';
import { fitsUpscale, MODELS, withAlpha } from './service';
import type { ModelId } from './service';

const NAMES = Object.keys(MODELS) as ModelId[];

class TooBig extends Error {}

export const tool = defineVkTool({
  id: 'image-upscale',
  template: 'visual',
  category: 'Images',
  icon: PhotoUp,
  keywords: ['upscale', 'enlarge', 'super resolution', 'sharper', 'ai', 'swin2sr', 'ampliar', 'aumentar', 'resolução', 'melhorar qualidade'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/upscale.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  errors: ['unreadable', 'too-big', 'model-failed'],
  options: [{ kind: 'segmented', key: 'model', values: NAMES, default: 'quality' }],
  run: async (input, opts, ctx) => {
    const model = pick(opts.model, NAMES);
    try {
      return await runPixels(input, async (src) => {
        if (!fitsUpscale(src.width, src.height)) {
          throw new TooBig();
        }
        const rgb = await (await import('./model')).upscaleRgb(src, model, (fraction) => ctx.progress(fraction * 0.5));
        return withAlpha(rgb, src);
      }, { suffix: `-x${MODELS[model].scale}`, mime: 'image/png' });
    }
    catch (error) {
      if (error instanceof TooBig) {
        return { id: input.id, status: 'error', error: { code: 'too-big' } };
      }
      return { id: input.id, status: 'error', error: { code: 'model-failed', details: String(error) } };
    }
  },
});

