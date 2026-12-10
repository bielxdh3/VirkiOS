import ArrowsJoin from '~icons/tabler/arrows-join';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick, text } from '../_image-kit/options';
import { newName, readPixels, UnreadableError, writePixels } from '../_image-kit/raster';
import { stitch } from './service';

const DIRECTIONS = ['horizontal', 'vertical'] as const;
const MODES = ['match', 'original'] as const;
const ALIGNS = ['start', 'center', 'end'] as const;
const BACKGROUNDS = ['color', 'transparent'] as const;

export const tool = defineVkTool({
  id: 'stitch-images',
  template: 'juntar',
  category: 'Images',
  icon: ArrowsJoin,
  keywords: ['stitch', 'join', 'merge images', 'side by side', 'panorama', 'unir imagens', 'juntar', 'lado a lado', 'emendar'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/stitch.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  preview: 'image',
  errors: ['unreadable'],
  options: [
    { kind: 'segmented', key: 'direction', values: [...DIRECTIONS], default: 'horizontal' },
    { kind: 'segmented', key: 'resizeMode', values: [...MODES], default: 'match' },
    { kind: 'segmented', key: 'alignment', values: [...ALIGNS], default: 'center' },
    { kind: 'range', key: 'gap', min: 0, max: 200, default: 0 },
    { kind: 'segmented', key: 'background', values: [...BACKGROUNDS], default: 'color' },
    { kind: 'color', key: 'color', default: '#ffffff' },
  ],
  run: async (input, opts) => {
    try {
      const images = [];
      for (const file of input.files ?? []) {
        images.push(await readPixels(file));
      }
      const out = stitch(images, {
        direction: pick(opts.direction, DIRECTIONS),
        resizeMode: pick(opts.resizeMode, MODES),
        alignment: pick(opts.alignment, ALIGNS),
        gap: num(opts.gap, 0, 0, 200),
        background: pick(opts.background, BACKGROUNDS),
        color: text(opts.color, '#ffffff'),
      });
      const blob = await writePixels(out, 'image/png');
      const name = newName('stitched', '', blob.type);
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
