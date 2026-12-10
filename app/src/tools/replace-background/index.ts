import PhotoEdit from '~icons/tabler/photo-edit';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick, text } from '../_image-ai/options';
import type { Pixels } from '../_image-ai/pixels';
import { readPixels, runPixels } from '../_image-ai/raster';
import { MODES, replaceBackground } from './service';

export const tool = defineVkTool({
  id: 'replace-background',
  template: 'visual',
  category: 'Images',
  icon: PhotoEdit,
  keywords: ['background', 'replace background', 'blur background', 'portrait', 'cutout', 'fundo', 'trocar fundo', 'desfocar fundo', 'retrato', 'recorte'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/background-replace.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  errors: ['unreadable', 'image-missing', 'image-unreadable', 'model-failed'],
  options: [
    { kind: 'segmented', key: 'mode', values: [...MODES], default: 'blur' },
    { kind: 'secondFile', key: 'image', accept: 'image/*' },
    { kind: 'color', key: 'color', default: '#ffffff' },
    { kind: 'range', key: 'blur', min: 1, max: 100, default: 60 },
  ],
  run: async (input, opts, ctx) => {
    const mode = pick(opts.mode, MODES);
    let image: Pixels | undefined;
    if (mode === 'image') {
      if (!(opts.image instanceof File)) {
        return { id: input.id, status: 'error', error: { code: 'image-missing' } };
      }
      try {
        image = await readPixels(opts.image);
      }
      catch (error) {
        return { id: input.id, status: 'error', error: { code: 'image-unreadable', details: String(error) } };
      }
    }
    try {
      return await runPixels(input, async (src) => {
        const cutout = await (await import('./model')).cutOut(src, (fraction) => ctx.progress(fraction * 0.5));
        return replaceBackground(src, cutout, { mode, color: text(opts.color, '#ffffff'), blur: num(opts.blur, 60, 1, 100), image });
      }, { suffix: '-new-background' });
    }
    catch (error) {
      return { id: input.id, status: 'error', error: { code: 'model-failed', details: String(error) } };
    }
  },
});
