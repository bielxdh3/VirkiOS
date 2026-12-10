import LayoutBoard from '~icons/tabler/layout-board';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick, text } from '../_image-kit/options';
import { newName, readPixels, UnreadableError, writePixels } from '../_image-kit/raster';
import { packSprites, spriteCss, spriteJson, spriteName } from './service';

const BACKGROUNDS = ['transparent', 'color'] as const;
const OUTPUTS = ['css', 'json'] as const;

export const tool = defineVkTool({
  id: 'sprite-sheet',
  template: 'juntar',
  category: 'Images',
  icon: LayoutBoard,
  keywords: ['sprite', 'sprite sheet', 'atlas', 'css sprite', 'icons', 'game', 'ícones', 'folha de sprites', 'coordenadas'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/sprite-sheet.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  preview: 'image',
  errors: ['unreadable'],
  options: [
    { kind: 'segmented', key: 'output', values: [...OUTPUTS], default: 'css' },
    { kind: 'range', key: 'columns', min: 0, max: 20, default: 0 },
    { kind: 'range', key: 'padding', min: 0, max: 50, default: 0 },
    { kind: 'segmented', key: 'background', values: [...BACKGROUNDS], default: 'transparent' },
    { kind: 'color', key: 'color', default: '#ffffff' },
  ],
  run: async (input, opts) => {
    try {
      const taken = new Set<string>();
      const items = [];
      for (const file of input.files ?? []) {
        items.push({ name: spriteName(file.name, taken), image: await readPixels(file) });
      }
      const sheet = packSprites(items, {
        columns: num(opts.columns, 0, 0, 20),
        padding: num(opts.padding, 0, 0, 50),
        background: pick(opts.background, BACKGROUNDS),
        color: text(opts.color, '#ffffff'),
      });
      const blob = await writePixels(sheet.image, 'image/png');
      const name = newName('sprites', '', blob.type);
      const output = pick(opts.output, OUTPUTS);
      return {
        id: input.id,
        status: 'ok',
        blob: new File([blob], name, { type: blob.type }),
        name,
        bytesAfter: blob.size,
        text: output === 'css' ? spriteCss(sheet, name) : spriteJson(sheet, name),
      };
    }
    catch (error) {
      if (error instanceof UnreadableError) {
        return { id: input.id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
