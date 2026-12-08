import Eraser from '~icons/tabler/eraser';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { createTransparentFile } from './service';

export const tool = defineVkTool({
  id: 'image-transparent',
  template: 'visual',
  category: 'Images',
  icon: Eraser,
  keywords: ['image', 'transparent', 'background', 'png', 'imagem', 'transparente', 'fundo', 'remover'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/image/generic/create-transparent', license: 'MIT' },
  accept: { mime: ['image/*'], ext: [] },
  visual: { pick: 'color' },
  live: true,
  options: [
    { kind: 'color', key: 'color', default: '#ffffff' },
    { kind: 'range', key: 'tolerance', min: 0, max: 100, default: 10 },
  ],
  run: async (input, opts) => {
    const file = await createTransparentFile(input.file!, String(opts.color), Number(opts.tolerance));
    return { id: input.id, status: 'ok', blob: file, name: file.name, bytesBefore: input.file!.size, bytesAfter: file.size };
  },
});
