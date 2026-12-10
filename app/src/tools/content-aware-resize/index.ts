import ArrowAutofitWidth from '~icons/tabler/arrow-autofit-width';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { runPixelsOffThread } from '../_image-kit/pixel-client';

export const tool = defineVkTool({
  id: 'content-aware-resize',
  template: 'visual',
  category: 'Images',
  icon: ArrowAutofitWidth,
  keywords: ['content aware', 'seam carving', 'smart resize', 'liquid rescale', 'redimensionar inteligente', 'sem distorcer', 'reduzir largura'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/content-aware-resize.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  errors: ['unreadable', 'bad-size'],
  options: [
    { kind: 'number', key: 'width', unit: 'px', min: 0, max: 20000, default: 0 },
    { kind: 'number', key: 'height', unit: 'px', min: 0, max: 20000, default: 0 },
  ],
  run: (input, opts, ctx) => {
    const width = num(opts.width, 0, 0, 20000);
    const height = num(opts.height, 0, 0, 20000);
    if (width === 0 && height === 0) {
      return Promise.resolve({ id: input.id, status: 'error' as const, error: { code: 'bad-size' } });
    }
    return runPixels(input, (px) => runPixelsOffThread({ kind: 'content-aware-resize', pixels: px, options: { width, height } }, { onProgress: ctx.progress, signal: ctx.signal }), { suffix: '-resized' });
  },
});
