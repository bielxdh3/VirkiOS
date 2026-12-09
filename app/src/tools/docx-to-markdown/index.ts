import FileTypeDocx from '~icons/tabler/file-type-docx';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { BadDocxError, convertDocx } from './service';
import type { DocxOutput } from './service';

export const tool = defineVkTool({
  id: 'docx-to-markdown',
  template: 'arquivos',
  category: 'Markdown',
  icon: FileTypeDocx,
  keywords: ['docx', 'word', 'markdown', 'html', 'converter', 'documento', 'pandoc', 'markitdown'],
  source: { original: null, license: 'GPL-3.0' },
  accept: { mime: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'], ext: ['.docx'] },
  options: [{ kind: 'segmented', key: 'output', values: ['md', 'html'], default: 'md' }],
  errors: ['bad-docx'],
  run: async ({ id, file }, opts) => {
    try {
      const out = await convertDocx(file!, opts.output as DocxOutput);
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if (error instanceof BadDocxError) {
        return { id, status: 'error', error: { code: 'bad-docx', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
