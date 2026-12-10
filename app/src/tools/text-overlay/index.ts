import Typography from '~icons/tabler/typography';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick, text } from '../_image-kit/options';
import { rasterizeText, runPixels } from '../_image-kit/raster';
import { FONT_STACKS } from '../_image-kit/text';
import type { FontName } from '../_image-kit/text';
import { fontPixels, overlayText } from './service';

const POSITIONS = ['bottom', 'top', 'center', 'custom'] as const;

export const tool = defineVkTool({
  id: 'text-overlay',
  template: 'visual',
  category: 'Images',
  icon: Typography,
  keywords: ['text', 'caption', 'title', 'overlay', 'texto', 'legenda', 'título', 'escrever na imagem'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/text-overlay.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable', 'no-text'],
  options: [
    { kind: 'textarea', key: 'text', default: '' },
    { kind: 'range', key: 'fontSize', min: 1, max: 30, step: 0.5, default: 6 },
    { kind: 'color', key: 'color', default: '#ffffff' },
    { kind: 'select', key: 'position', values: [...POSITIONS], default: 'bottom' },
    { kind: 'checkbox', key: 'shadow', default: true },
  ],
  advanced: [
    {
      group: 'text',
      icon: Typography,
      options: [
        { kind: 'select', key: 'font', values: Object.keys(FONT_STACKS), default: 'sans' },
        { kind: 'checkbox', key: 'wrap', default: true },
        { kind: 'range', key: 'maxWidth', min: 10, max: 100, default: 90 },
        { kind: 'checkbox', key: 'backgroundBox', default: false },
        { kind: 'color', key: 'backgroundColor', default: '#000000' },
        { kind: 'range', key: 'x', min: 0, max: 100, default: 50 },
        { kind: 'range', key: 'y', min: 0, max: 100, default: 50 },
      ],
    },
  ],
  run: (input, opts) => {
    const caption = text(opts.text).trim();
    if (!caption) {
      return Promise.resolve({ id: input.id, status: 'error' as const, error: { code: 'no-text' } });
    }
    return runPixels(input, (src) => {
      const size = fontPixels(src.width, num(opts.fontSize, 6, 1, 30));
      const layer = rasterizeText(caption, {
        family: FONT_STACKS[pick(opts.font, Object.keys(FONT_STACKS) as FontName[])],
        size,
        color: text(opts.color, '#ffffff'),
        maxWidth: opts.wrap ? (src.width * num(opts.maxWidth, 90, 10, 100)) / 100 : undefined,
        padding: opts.backgroundBox ? Math.round(size * 0.3) : 0,
      });
      return overlayText(src, layer, {
        position: pick(opts.position, POSITIONS),
        x: num(opts.x, 50, 0, 100),
        y: num(opts.y, 50, 0, 100),
        backgroundBox: Boolean(opts.backgroundBox),
        backgroundColor: text(opts.backgroundColor, '#000000'),
        shadow: Boolean(opts.shadow),
        fontSize: size,
      });
    }, { suffix: '-text' });
  },
});
