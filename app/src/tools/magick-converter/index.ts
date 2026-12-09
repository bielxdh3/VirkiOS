import PhotoCog from '~icons/tabler/photo-cog';
import wasmUrl from '@imagemagick/magick-wasm/magick.wasm?url';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { OUTPUT_FORMATS, UnreadableImageError, convertWithMagick } from './service';
import type { MagickOutput } from './service';

export const tool = defineVkTool({
  id: 'magick-converter',
  template: 'arquivos',
  category: 'Images',
  icon: PhotoCog,
  keywords: ['imagemagick', 'graphicsmagick', 'magick', 'tiff', 'tif', 'psd', 'photoshop', 'tga', 'dds', 'pcx', 'exr', 'xcf', 'raw', 'cr2', 'nef', 'dng', 'image', 'imagem', 'converter'],
  source: { original: 'https://github.com/dlemstra/magick-wasm/tree/0.0.46', license: 'GPL-3.0' },
  accept: {
    mime: ['image/*'],
    ext: [
      '.tif', '.tiff', '.psd', '.tga', '.dds', '.pcx', '.exr', '.xcf', '.bmp', '.gif', '.png', '.jpg', '.jpeg', '.webp', '.ico', '.hdr', '.pbm', '.pgm', '.ppm', '.pnm',
      '.sgi', '.xpm', '.wbmp', '.cr2', '.cr3', '.nef', '.arw', '.dng', '.orf', '.rw2', '.raf', '.pef', '.srw',
    ],
  },
  options: [
    { kind: 'segmented', key: 'outputFormat', values: Object.keys(OUTPUT_FORMATS), default: 'png' },
    { kind: 'range', key: 'quality', min: 10, max: 100, step: 5, default: 90 },
  ],
  errors: ['unreadable'],
  run: async ({ id, file }, opts) => {
    try {
      const out = await convertWithMagick(file!, { outputFormat: opts.outputFormat as MagickOutput, quality: Number(opts.quality), wasm: wasmUrl });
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
