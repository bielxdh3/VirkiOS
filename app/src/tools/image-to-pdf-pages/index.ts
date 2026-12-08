import LayoutGrid from '~icons/tabler/layout-grid';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { BadImageError, BadScaleError, TooManyPagesError, fromPts, splitImagesToPDF, toPts } from './service';
import type { InitialValuesType, units } from './service';

// The keys of pdf-lib's PageSizes, written out so the menu does not load pdf-lib (the test compares them).
const PAGE_FORMATS = [
  '4A0', '2A0', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10',
  'B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10',
  'C0', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10',
  'RA0', 'RA1', 'RA2', 'RA3', 'RA4', 'SRA0', 'SRA1', 'SRA2', 'SRA3', 'SRA4',
  'Executive', 'Folio', 'Legal', 'Letter', 'Tabloid',
];

export const tool = defineVkTool({
  id: 'image-to-pdf-pages',
  template: 'arquivos',
  category: 'Images',
  icon: LayoutGrid,
  keywords: ['split', 'image', 'pages', 'large', 'map', 'pdf', 'print', 'dividir', 'imagem', 'páginas', 'mapa', 'imprimir', 'pôster'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/image/generic/split',
    license: 'MIT',
  },
  accept: { mime: ['image/*'], ext: [] },
  options: [
    { kind: 'select', key: 'pageFormat', default: 'A4', values: PAGE_FORMATS },
    { kind: 'number', key: 'padding', default: 5, min: 0, step: 1 },
    { kind: 'number', key: 'pxPerSquareQuantity', default: 1620, min: 1, step: 1 },
    { kind: 'number', key: 'squareQuantity', default: 20, min: 1, step: 1 },
    { kind: 'number', key: 'unitsPerOneSquare', default: 25.4, min: 0, step: 1 },
    {
      kind: 'segmented',
      key: 'unitKind',
      default: 'mm',
      values: ['pt', 'mm', 'in'],
      // As the original: a new unit puts the square back to 72 pt and the margin to 5 mm.
      sets: (unit: never) => ({
        unitsPerOneSquare: fromPts(72, unit as units),
        padding: Math.round(fromPts(toPts(5, 'mm'), unit as units) * 100) / 100,
      }),
    },
  ],
  errors: ['bad-image', 'bad-scale', 'too-many-pages', 'split-failed'],
  preview: 'pdf',
  run: async ({ id, file }, opts, ctx) => {
    try {
      const out = await splitImagesToPDF(file!, opts as unknown as InitialValuesType, ctx);
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      const code = error instanceof BadImageError
        ? 'bad-image'
        : error instanceof BadScaleError ? 'bad-scale' : error instanceof TooManyPagesError ? 'too-many-pages' : 'split-failed';
      return { id, status: 'error', error: { code, details: String(error) } };
    }
  },
});
