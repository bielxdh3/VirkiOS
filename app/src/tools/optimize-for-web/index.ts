import Rocket from '~icons/tabler/rocket';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick } from '../_image-kit/options';
import { UnreadableError } from '../_image-kit/raster';
import { FORMATS, optimizeForWeb } from './service';

const NAMES = Object.keys(FORMATS) as (keyof typeof FORMATS)[];

export const tool = defineVkTool({
  id: 'optimize-for-web',
  template: 'arquivos',
  category: 'Images',
  icon: Rocket,
  keywords: ['optimize', 'web', 'compress', 'resize', 'webp', 'avif', 'jpeg', 'otimizar', 'site', 'comprimir', 'reduzir'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/optimize-for-web.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  preview: 'image',
  options: [
    { kind: 'segmented', key: 'format', values: NAMES, default: 'webp' },
    { kind: 'range', key: 'quality', min: 10, max: 100, step: 5, default: 80 },
    { kind: 'number', key: 'maxWidth', unit: 'px', min: 0, max: 20000, default: 1920 },
    { kind: 'number', key: 'maxHeight', unit: 'px', min: 0, max: 20000, default: 0 },
  ],
  errors: ['unreadable'],
  run: async ({ id, file }, opts) => {
    try {
      const out = await optimizeForWeb(file!, {
        format: pick(opts.format, NAMES),
        quality: num(opts.quality, 80, 1, 100),
        maxWidth: num(opts.maxWidth, 1920, 0, 20000),
        maxHeight: num(opts.maxHeight, 0, 0, 20000),
      });
      return out ? { id, status: 'ok', blob: out, name: out.name, bytesBefore: file!.size, bytesAfter: out.size } : { id, status: 'same', blob: file, name: file!.name };
    }
    catch (error) {
      if (error instanceof UnreadableError) {
        return { id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
