import ArrowsMaximize from '~icons/tabler/arrows-maximize';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick, text } from '../_image-kit/options';
import { runPixels } from '../_image-kit/raster';
import { padImage } from './service';

const MODES = ['ratio', 'size', 'margin'] as const;
const RATIOS = ['1x1', '16x9', '9x16', '4x3', '3x4', 'custom'] as const;
const BACKGROUNDS = ['color', 'transparent', 'blur'] as const;

export const tool = defineVkTool({
  id: 'image-pad',
  template: 'visual',
  category: 'Images',
  icon: ArrowsMaximize,
  keywords: ['pad', 'extend canvas', 'aspect ratio', 'letterbox', 'margin', 'borda', 'ampliar tela', 'proporção', 'margem', 'fundo'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/image-pad.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [
    { kind: 'segmented', key: 'mode', values: [...MODES], default: 'ratio' },
    { kind: 'select', key: 'ratio', values: [...RATIOS], default: '1x1' },
    { kind: 'segmented', key: 'background', values: [...BACKGROUNDS], default: 'color' },
    { kind: 'color', key: 'color', default: '#ffffff' },
  ],
  advanced: [
    {
      group: 'size',
      icon: ArrowsMaximize,
      options: [
        { kind: 'number', key: 'ratioW', min: 1, max: 100, default: 1 },
        { kind: 'number', key: 'ratioH', min: 1, max: 100, default: 1 },
        { kind: 'number', key: 'width', unit: 'px', min: 1, max: 8000, default: 1080 },
        { kind: 'number', key: 'height', unit: 'px', min: 1, max: 8000, default: 1080 },
        { kind: 'number', key: 'margin', unit: 'px', min: 0, max: 2000, default: 40 },
      ],
    },
  ],
  run: (input, opts) => {
    const ratio = pick(opts.ratio, RATIOS);
    const [rw, rh] = ratio === 'custom' ? [num(opts.ratioW, 1, 1, 100), num(opts.ratioH, 1, 1, 100)] : ratio.split('x').map(Number);
    return runPixels(input, (px) => padImage(px, {
      mode: pick(opts.mode, MODES),
      ratioW: rw,
      ratioH: rh,
      width: num(opts.width, 1080, 1, 8000),
      height: num(opts.height, 1080, 1, 8000),
      margin: num(opts.margin, 40, 0, 2000),
      background: pick(opts.background, BACKGROUNDS),
      color: text(opts.color, '#ffffff'),
    }), { suffix: '-padded', mime: opts.background === 'transparent' ? 'image/png' : undefined });
  },
});
