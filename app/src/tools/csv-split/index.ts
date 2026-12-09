import Scissors from '~icons/tabler/scissors';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { splitCsv } from './service';

export const tool = defineVkTool({
  id: 'csv-split',
  template: 'arquivos',
  category: 'Data',
  icon: Scissors,
  keywords: ['csv', 'split', 'dividir', 'cortar', 'partes', 'planilha', 'linhas'],
  source: { original: null, license: 'GPL-3.0' },
  accept: { mime: ['text/csv', 'text/plain', 'application/vnd.ms-excel'], ext: ['.csv', '.tsv', '.txt'] },
  options: [
    { kind: 'number', key: 'rows', default: 1000, min: 1, step: 1 },
    { kind: 'checkbox', key: 'header', default: true },
  ],
  errors: ['empty'],
  run: async ({ id, file }, opts) => {
    try {
      const out = await splitCsv(file!, { rows: Number(opts.rows) || 1000, header: opts.header !== false });
      return out === 'same' ? { id, status: 'same', blob: file, name: file!.name } : { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if ((error as Error).message === 'empty') {
        return { id, status: 'error', error: { code: 'empty' } };
      }
      throw error;
    }
  },
});
