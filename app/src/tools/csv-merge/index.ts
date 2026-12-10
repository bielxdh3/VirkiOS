import ArrowsJoin from '~icons/tabler/arrows-join';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { mergeCsv } from './service';

export const tool = defineVkTool({
  id: 'csv-merge',
  template: 'juntar',
  category: 'Data',
  icon: ArrowsJoin,
  keywords: ['csv', 'merge', 'join', 'juntar', 'unir', 'planilha', 'colunas'],
  source: { original: null, license: 'GPL-3.0' },
  accept: { mime: ['text/csv', 'text/plain', 'application/vnd.ms-excel'], ext: ['.csv', '.tsv', '.txt'] },
  options: [{ kind: 'checkbox', key: 'header', default: true }],
  errors: ['empty'],
  run: async ({ id, files }, opts) => {
    try {
      const out = await mergeCsv(files!, { header: opts.header !== false });
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if ((error as Error).message === 'empty') {
        return { id, status: 'error', error: { code: 'empty' } };
      }
      throw error;
    }
  },
});
