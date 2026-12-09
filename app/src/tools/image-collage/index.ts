import LayoutGrid from '~icons/tabler/layout-grid';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick, text } from '../_image-kit/options';
import { newName, readPixels, UnreadableError, writePixels } from '../_image-kit/raster';
import { makeCollage } from './service';

const RATIOS = ['1x1', '4x3', '3x2', '16x9', '3x4', '2x3', '9x16'] as const;
const FITS = ['cover', 'contain'] as const;
const BACKGROUNDS = ['color', 'transparent'] as const;

export const tool = defineVkTool({
  id: 'image-collage',
  template: 'juntar',
  category: 'Images',
  icon: LayoutGrid,
  keywords: ['collage', 'grid', 'mosaic', 'photo grid', 'colagem', 'grade', 'mosaico', 'várias fotos'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/collage.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  preview: 'image',
  errors: ['unreadable'],
  options: [
    { kind: 'range', key: 'columns', min: 1, max: 8, default: 3 },
    { kind: 'select', key: 'ratio', values: [...RATIOS], default: '1x1' },
    { kind: 'range', key: 'gap', min: 0, max: 100, default: 12 },
    { kind: 'segmented', key: 'background', values: [...BACKGROUNDS], default: 'color' },
    { kind: 'color', key: 'color', default: '#ffffff' },
  ],
  advanced: [
    {
      group: 'cells',
      icon: LayoutGrid,
      options: [
        { kind: 'number', key: 'cellSize', unit: 'px', min: 50, max: 2000, default: 500 },
        { kind: 'segmented', key: 'fit', values: [...FITS], default: 'cover' },
        { kind: 'range', key: 'cornerRadius', min: 0, max: 200, default: 0 },
      ],
    },
  ],
  run: async (input, opts) => {
    try {
      const images = [];
      for (const file of input.files ?? []) {
        images.push(await readPixels(file));
      }
      const [ratioW, ratioH] = pick(opts.ratio, RATIOS).split('x').map(Number);
      const out = makeCollage(images, {
        columns: num(opts.columns, 3, 1, 8),
        cellSize: num(opts.cellSize, 500, 50, 2000),
        ratioW,
        ratioH,
        gap: num(opts.gap, 12, 0, 100),
        cornerRadius: num(opts.cornerRadius, 0, 0, 200),
        fit: pick(opts.fit, FITS),
        background: pick(opts.background, BACKGROUNDS),
        color: text(opts.color, '#ffffff'),
      });
      const blob = await writePixels(out, 'image/png');
      const name = newName('collage', '', blob.type);
      return { id: input.id, status: 'ok', blob: new File([blob], name, { type: blob.type }), name, bytesAfter: blob.size };
    }
    catch (error) {
      if (error instanceof UnreadableError) {
        return { id: input.id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
