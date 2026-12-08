import PhotoDown from '~icons/tabler/photo-down';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { compressImage } from './service';

export const tool = defineVkTool({
  id: 'image-compress',
  template: 'arquivos',
  category: 'Images',
  icon: PhotoDown,
  keywords: ['image', 'compress', 'reduce', 'quality', 'imagem', 'comprimir', 'diminuir', 'foto'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/image/generic/compress',
    license: 'MIT',
  },
  accept: { mime: ['image/*'], ext: [] },
  options: [
    { kind: 'number', key: 'maxFileSizeInMB', default: 1, min: 0.1, step: 0.1 },
    { kind: 'number', key: 'quality', default: 80, min: 10, max: 100, step: 1 },
  ],
  errors: ['unsupported-format', 'compress-failed'],
  preview: 'image',
  run: async ({ id, file }, opts, ctx) => {
    // The library redraws these as a still picture and keeps the old name: no animation, no vectors, wrong extension.
    if (['image/gif', 'image/svg+xml'].includes(file!.type)) {
      return { id, status: 'error', error: { code: 'unsupported-format' } };
    }
    try {
      const out = await compressImage(
        file!,
        // An emptied number field gives null.
        { maxFileSizeInMB: Number(opts.maxFileSizeInMB) || 1, quality: Number(opts.quality) || 80 },
        { signal: ctx.signal, onProgress: (percent) => ctx.progress(percent / 100) },
      );
      return { id, status: 'ok', blob: out, name: out.name, bytesBefore: file!.size, bytesAfter: out.size };
    }
    catch (error) {
      return { id, status: 'error', error: { code: 'compress-failed', details: String(error) } };
    }
  },
});
