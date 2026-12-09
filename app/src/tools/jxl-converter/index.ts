import PhotoCog from '~icons/tabler/photo-cog';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { OUTPUT_FORMATS, UnreadableImageError, convertJxl } from './service';
import type { JxlOutput } from './service';

export const tool = defineVkTool({
  id: 'jxl-converter',
  template: 'arquivos',
  category: 'Images',
  icon: PhotoCog,
  keywords: ['jxl', 'jpeg xl', 'jpegxl', 'png', 'jpg', 'jpeg', 'image', 'converter', 'imagem', 'formato'],
  source: { original: 'https://github.com/jamsinclair/jSquash/tree/main/packages/jxl', license: 'GPL-3.0' },
  accept: {
    mime: ['image/jxl', 'image/png', 'image/jpeg'],
    ext: ['.jxl', '.png', '.jpg', '.jpeg'],
  },
  options: [
    { kind: 'segmented', key: 'outputFormat', values: Object.keys(OUTPUT_FORMATS), default: 'jxl' },
    { kind: 'range', key: 'quality', min: 10, max: 100, step: 5, default: 90 },
  ],
  errors: ['unreadable'],
  run: async ({ id, file }, opts) => {
    try {
      const out = await convertJxl(file!, { outputFormat: opts.outputFormat as JxlOutput, quality: Number(opts.quality) });
      if (out === 'same') {
        return { id, status: 'same', blob: file, name: file!.name };
      }
      return { id, status: 'ok', blob: out, name: out.name, bytesBefore: file!.size, bytesAfter: out.size };
    }
    catch (error) {
      if (error instanceof UnreadableImageError) {
        return { id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
