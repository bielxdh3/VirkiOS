import TableRow from '~icons/tabler/table-row';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { csvRowsToColumns } from './service';

export const tool = defineVkTool({
  id: 'csv-rows-to-columns',
  template: 'texto',
  category: 'Data',
  icon: TableRow,
  keywords: ['csv', 'rows', 'columns', 'transpose', 'linhas', 'colunas'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/csv/csv-rows-to-columns',
    license: 'MIT',
  },
  options: [
    { kind: 'toggle', key: 'emptyValuesFilling', default: false },
    { kind: 'text', key: 'customFiller', default: 'x' },
    { kind: 'text', key: 'commentCharacter', default: '//' },
  ],
  run: async (input, opts) => {
    const text = input.text ?? '';
    return {
      id: input.id,
      status: 'ok',
      text: text.trim() ? csvRowsToColumns(text, Boolean(opts.emptyValuesFilling), String(opts.customFiller), String(opts.commentCharacter)) : '',
    };
  },
});
