import Palette from '~icons/tabler/palette';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick } from '../_image-kit/options';
import { newName, readPixels, UnreadableError, writePixels } from '../_image-kit/raster';
import { extractPalette, paletteText, swatchStrip } from './service';

const FORMATS = ['hex', 'rgb', 'hsl'] as const;

export const tool = defineVkTool({
  id: 'color-palette',
  template: 'visual',
  category: 'Images',
  icon: Palette,
  keywords: ['palette', 'colors', 'dominant', 'hex', 'swatch', 'paleta', 'cores', 'dominantes', 'copiar cor'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/color-palette.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'range', key: 'count', min: 2, max: 16, default: 6 },
    { kind: 'segmented', key: 'format', values: [...FORMATS], default: 'hex' },
  ],
  run: async (input, opts) => {
    try {
      const palette = extractPalette(await readPixels(input.file!), num(opts.count, 6, 2, 16));
      const blob = await writePixels(swatchStrip(palette), 'image/png');
      const name = newName(input.file!.name, '-palette', blob.type);
      return { id: input.id, status: 'ok', blob: new File([blob], name, { type: blob.type }), name, text: paletteText(palette, pick(opts.format, FORMATS)) };
    }
    catch (error) {
      if (error instanceof UnreadableError) {
        return { id: input.id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
