import Adjustments from '~icons/tabler/adjustments';
import Dimensions from '~icons/tabler/dimensions';
import DropletHalf from '~icons/tabler/droplet-half-2';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { changeOpacity } from './service';
import type { OpacityOptions } from './service';

export const tool = defineVkTool({
  id: 'image-opacity',
  template: 'visual',
  category: 'Images',
  icon: DropletHalf,
  keywords: ['image', 'opacity', 'transparency', 'gradient', 'imagem', 'opacidade', 'transparência', 'degradê'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/image/generic/change-opacity', license: 'MIT' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  options: [
    { kind: 'range', key: 'opacity', min: 0, max: 1, step: 0.1, default: 0.5 },
    { kind: 'segmented', key: 'mode', values: ['solid', 'gradient'], default: 'solid' },
    { kind: 'segmented', key: 'backgroundMode', values: ['transparent', 'color'], default: 'transparent' },
    { kind: 'color', key: 'backgroundColor', default: '#ffffff' },
  ],
  advanced: [
    {
      group: 'gradient',
      icon: Adjustments,
      options: [
        { kind: 'segmented', key: 'gradientType', values: ['linear', 'radial'], default: 'linear' },
        { kind: 'segmented', key: 'gradientDirection', values: ['inside-out', 'outside-in'], default: 'inside-out' },
      ],
    },
    {
      group: 'area',
      icon: Dimensions,
      options: [
        { kind: 'number', key: 'areaLeft', unit: 'px', min: 0, default: 0 },
        { kind: 'number', key: 'areaTop', unit: 'px', min: 0, default: 0 },
        { kind: 'number', key: 'areaWidth', unit: 'px', min: 0, default: 0 },
        { kind: 'number', key: 'areaHeight', unit: 'px', min: 0, default: 0 },
      ],
    },
  ],
  run: async (input, opts) => {
    const file = await changeOpacity(input.file!, {
      ...(opts as unknown as OpacityOptions),
      opacity: Number(opts.opacity),
      // An emptied number field arrives as null.
      areaLeft: Number(opts.areaLeft ?? 0),
      areaTop: Number(opts.areaTop ?? 0),
      areaWidth: Number(opts.areaWidth ?? 0),
      areaHeight: Number(opts.areaHeight ?? 0),
    });
    return { id: input.id, status: 'ok', blob: file, name: file.name, bytesBefore: input.file!.size, bytesAfter: file.size };
  },
});
