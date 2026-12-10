import PhotoCog from '~icons/tabler/photo-cog';
import vipsWasm from 'wasm-vips/vips.wasm?url';
import vipsHeifWasm from 'wasm-vips/vips-heif.wasm?url';
import vipsJxlWasm from 'wasm-vips/vips-jxl.wasm?url';
import vipsResvgWasm from 'wasm-vips/vips-resvg.wasm?url';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { ConversionFailedError, OUTPUT_FORMATS, UnreadableImageError, convertWithVips } from './service';
import type { VipsApi, VipsOutput } from './service';

const FILES: Record<string, string> = {
  'vips.wasm': vipsWasm,
  'vips-heif.wasm': vipsHeifWasm,
  'vips-jxl.wasm': vipsJxlWasm,
  'vips-resvg.wasm': vipsResvgWasm,
};

/** The wasm files are bundled with the portal, so nothing is loaded from anywhere else. */
async function engine(): Promise<VipsApi> {
  const { default: Vips } = await import('wasm-vips');
  return (await Vips({ locateFile: (name: string) => FILES[name.split('/').pop()!] ?? name })) as VipsApi;
}

export const tool = defineVkTool({
  id: 'vips-converter',
  template: 'arquivos',
  category: 'Images',
  icon: PhotoCog,
  keywords: ['libvips', 'vips', 'avif', 'jxl', 'jpeg xl', 'webp', 'tiff', 'heic', 'svg', 'image', 'imagem', 'convert', 'converter'],
  source: { original: 'https://github.com/kleisauke/wasm-vips/tree/v0.0.19', license: 'GPL-3.0' },
  accept: { mime: ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/heic', 'image/heif', 'image/jxl', 'image/tiff', 'image/gif', 'image/svg+xml'], ext: ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.heic', '.heif', '.jxl', '.tif', '.tiff', '.gif', '.svg'] },
  options: [
    { kind: 'segmented', key: 'outputFormat', values: Object.keys(OUTPUT_FORMATS), default: 'webp' },
    { kind: 'range', key: 'quality', min: 10, max: 100, step: 5, default: 90 },
  ],
  errors: ['unreadable', 'convert-failed'],
  run: async ({ id, file }, opts) => {
    try {
      const out = await convertWithVips(file!, { outputFormat: opts.outputFormat as VipsOutput, quality: Number(opts.quality), engine });
      if (out === 'same') {
        return { id, status: 'same', blob: file, name: file!.name };
      }
      return { id, status: 'ok', blob: out, name: out.name, bytesBefore: file!.size, bytesAfter: out.size };
    }
    catch (error) {
      if (error instanceof ConversionFailedError) {
        return { id, status: 'error', error: { code: 'convert-failed', details: String(error.cause) } };
      }
      if (error instanceof UnreadableImageError) {
        return { id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
