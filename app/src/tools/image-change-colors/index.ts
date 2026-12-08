import ColorSwatch from '~icons/tabler/color-swatch';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { parseColor } from '../_omni-utils/image-canvas';
import type { Rgba } from '../_omni-utils/image-canvas';
import { processImage } from './service';

const TRANSPARENT: Rgba = [0, 0, 0, 0];

export const tool = defineVkTool({
  id: 'image-change-colors',
  template: 'visual',
  category: 'Images',
  icon: ColorSwatch,
  keywords: ['image', 'color', 'colour', 'replace', 'imagem', 'cor', 'cores', 'trocar'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/image/generic/change-colors', license: 'MIT' },
  accept: { mime: ['image/*'], ext: [] },
  visual: { pick: 'fromColor', pickUnticks: 'fromTransparent' },
  live: true,
  options: [
    { kind: 'color', key: 'fromColor', default: '#ffffff' },
    { kind: 'checkbox', key: 'fromTransparent', default: false },
    { kind: 'range', key: 'similarity', min: 0, max: 100, default: 10 },
    { kind: 'color', key: 'toColor', default: '#000000' },
    { kind: 'checkbox', key: 'toTransparent', default: false },
  ],
  run: async (input, opts) => {
    const from = opts.fromTransparent ? TRANSPARENT : parseColor(String(opts.fromColor));
    const to = opts.toTransparent ? TRANSPARENT : parseColor(String(opts.toColor));
    const file = await processImage(input.file!, from, to, Number(opts.similarity));
    return { id: input.id, status: 'ok', blob: file, name: file.name, bytesBefore: input.file!.size, bytesAfter: file.size };
  },
});
