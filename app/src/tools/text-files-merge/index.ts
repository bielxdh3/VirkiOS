import Files from '~icons/tabler/files';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type TextSeparator, mergeTextFiles } from './service';

export const tool = defineVkTool({
  id: 'text-files-merge',
  template: 'juntar',
  category: 'Text',
  icon: Files,
  keywords: ['text', 'txt', 'merge', 'join', 'juntar', 'unir', 'arquivos de texto', 'concatenar'],
  source: { original: null, license: 'GPL-3.0' },
  accept: { mime: ['text/plain', 'text/markdown', 'text/csv'], ext: ['.txt', '.md', '.log', '.csv'] },
  options: [{ kind: 'segmented', key: 'separator', values: ['newline', 'blank', 'name', 'none'], default: 'newline' }],
  run: async ({ id, files }, opts) => {
    const out = await mergeTextFiles(files!, { separator: (opts.separator as TextSeparator) ?? 'newline' });
    return { id, status: 'ok', blob: out, name: out.name };
  },
});
