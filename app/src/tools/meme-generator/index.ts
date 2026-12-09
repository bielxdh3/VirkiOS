import MoodHappy from '~icons/tabler/mood-happy';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, text } from '../_image-kit/options';
import { rasterizeText, runPixels } from '../_image-kit/raster';
import { FONT_STACKS } from '../_image-kit/text';
import { memeFontPixels, placeMemeText } from './service';

export const tool = defineVkTool({
  id: 'meme-generator',
  template: 'visual',
  category: 'Images',
  icon: MoodHappy,
  keywords: ['meme', 'caption', 'top text', 'bottom text', 'impact', 'legenda', 'texto', 'piada'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/meme-generator.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable', 'no-text'],
  options: [
    { kind: 'text', key: 'topText', default: '' },
    { kind: 'text', key: 'bottomText', default: '' },
    { kind: 'range', key: 'fontSize', min: 4, max: 20, step: 0.5, default: 10 },
    { kind: 'color', key: 'color', default: '#ffffff' },
    { kind: 'color', key: 'outlineColor', default: '#000000' },
  ],
  run: (input, opts) => {
    const top = text(opts.topText).trim();
    const bottom = text(opts.bottomText).trim();
    if (!top && !bottom) {
      return Promise.resolve({ id: input.id, status: 'error' as const, error: { code: 'no-text' } });
    }
    return runPixels(input, (src) => {
      const size = memeFontPixels(src.width, num(opts.fontSize, 10, 4, 20));
      const make = (value: string) => value
        ? rasterizeText(value, {
          family: FONT_STACKS.impact,
          size,
          weight: 'bold',
          color: text(opts.color, '#ffffff'),
          strokeColor: text(opts.outlineColor, '#000000'),
          strokeWidth: Math.max(2, Math.round(size * 0.08)),
          uppercase: true,
          maxWidth: src.width * 0.94,
          lineHeight: 1.1,
        })
        : null;
      return placeMemeText(src, make(top), make(bottom));
    }, { suffix: '-meme' });
  },
});
