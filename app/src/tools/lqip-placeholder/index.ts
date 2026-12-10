import Blur from '~icons/tabler/blur';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { dataUri } from '../_image-kit/base64';
import { num, pick } from '../_image-kit/options';
import { newName, readPixels, UnreadableError, writePixels } from '../_image-kit/raster';
import { lqipSnippets, makeLqip } from './service';


export const tool = defineVkTool({
  id: 'lqip-placeholder',
  template: 'visual',
  category: 'Images',
  icon: Blur,
  keywords: ['lqip', 'placeholder', 'blur', 'data uri', 'base64', 'lazy loading', 'miniatura', 'desfocada', 'carregamento'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/lqip-placeholder.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'range', key: 'width', min: 4, max: 64, default: 20 },
    { kind: 'segmented', key: 'format', values: ['webp', 'jpeg'], default: 'webp' },
    { kind: 'range', key: 'quality', min: 10, max: 90, step: 5, default: 50 },
  ],
  run: async (input, opts) => {
    try {
      const src = await readPixels(input.file!);
      const mime = pick(opts.format, ['webp', 'jpeg'] as const) === 'jpeg' ? 'image/jpeg' : 'image/webp';
      const blob = await writePixels(makeLqip(src, num(opts.width, 20, 4, 64)), mime, num(opts.quality, 50, 10, 90) / 100);
      const name = newName(input.file!.name, '-lqip', blob.type);
      const uri = dataUri(new Uint8Array(await blob.arrayBuffer()), blob.type);
      return { id: input.id, status: 'ok', blob: new File([blob], name, { type: blob.type }), name, bytesBefore: input.file!.size, bytesAfter: blob.size, text: lqipSnippets(uri, src.width, src.height) };
    }
    catch (error) {
      if (error instanceof UnreadableError) {
        return { id: input.id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
