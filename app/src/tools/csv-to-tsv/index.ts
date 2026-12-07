import IndentIncrease from '~icons/tabler/indent-increase';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { csvToTsv } from './service';

export const tool = defineVkTool({
  id: 'csv-to-tsv',
  template: 'texto',
  category: 'Data',
  icon: IndentIncrease,
  keywords: ['csv', 'tsv', 'convert', 'tab', 'converter', 'tabulação'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/csv/csv-to-tsv',
    license: 'MIT',
  },
  options: [
    { kind: 'text', key: 'delimiter', default: ',' },
    { kind: 'text', key: 'quoteCharacter', default: '"' },
    { kind: 'text', key: 'commentCharacter', default: '#' },
    { kind: 'toggle', key: 'header', default: true },
    { kind: 'toggle', key: 'emptyLines', default: true },
  ],
  run: async (input, opts) => {
    const text = input.text ?? '';
    return {
      id: input.id,
      status: 'ok',
      text: text.trim() ? csvToTsv(text, String(opts.delimiter), String(opts.quoteCharacter), String(opts.commentCharacter), Boolean(opts.header), Boolean(opts.emptyLines)) : '',
    };
  },
});
