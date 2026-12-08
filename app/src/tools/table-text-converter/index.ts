import TableIcon from '~icons/tabler/table';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { convertTable } from './service';
import type { TableFormat } from './service';

function errorCode(error: Error) {
  if (error.message.startsWith('No <table>')) {
    return 'no-table';
  }
  return error.message.startsWith('Invalid JSON') ? 'invalid-json' : 'no-data';
}

export const tool = defineVkTool({
  id: 'table-text-converter',
  template: 'texto',
  category: 'Text',
  icon: TableIcon,
  keywords: ['table', 'markdown', 'csv', 'tsv', 'html', 'mysql', 'json', 'tabela', 'converter'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/table-text-converter',
    license: 'MIT',
  },
  errors: ['no-table', 'invalid-json', 'no-data'],
  options: [
    { kind: 'toggle', key: 'autodetect', default: true },
    { kind: 'select', key: 'inputFormat', values: ['markdown', 'csv', 'tsv', 'html', 'mysql', 'json'], default: 'csv' },
    { kind: 'select', key: 'outputFormat', values: ['markdown', 'csv', 'tsv', 'html', 'mysql', 'json'], default: 'markdown' },
  ],
  run: textRun(
    (value, opts) => convertTable(value, {
      autodetect: Boolean(opts.autodetect),
      inputFormat: opts.inputFormat as TableFormat,
      outputFormat: opts.outputFormat as TableFormat,
    }),
    errorCode,
  ),
});
