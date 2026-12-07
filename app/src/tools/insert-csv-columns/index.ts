import ColumnInsertRight from '~icons/tabler/column-insert-right';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { splitCsv } from '../_omni-utils/csv';
import { type InitialValuesType, main } from './service';

export const tool = defineVkTool({
  id: 'insert-csv-columns',
  template: 'texto',
  category: 'Data',
  icon: ColumnInsertRight,
  keywords: ['csv', 'insert', 'columns', 'append', 'prepend', 'inserir', 'colunas', 'adicionar'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/csv/insert-csv-columns',
    license: 'MIT',
  },
  options: [
    { kind: 'textarea', key: 'csvToInsert', default: '' },
    { kind: 'text', key: 'separator', default: ',' },
    { kind: 'text', key: 'quoteChar', default: '"' },
    { kind: 'text', key: 'commentCharacter', default: '#' },
    { kind: 'toggle', key: 'customFill', default: false },
    { kind: 'text', key: 'customFillValue', default: '' },
    { kind: 'segmented', key: 'insertingPosition', values: ['prepend', 'append', 'custom'], default: 'append' },
    { kind: 'segmented', key: 'customPostionOptions', values: ['headerName', 'rowNumber'], default: 'headerName' },
    { kind: 'text', key: 'headerName', default: '' },
    { kind: 'number', key: 'rowNumber', default: 1 },
  ],
  errors: ['unknown-column', 'nothing-to-insert'],
  run: async (input, opts) => {
    const text = input.text ?? '';
    const options = {
      ...(opts as InitialValuesType),
      // As on the original screen, switching the custom fill off also forgets its value.
      customFillValue: opts.customFill ? String(opts.customFillValue) : '',
      rowNumber: Number(opts.rowNumber),
    };
    if (!text.trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    // The original would answer these two with an empty box or the unchanged CSV.
    if (!options.csvToInsert.trim()) {
      return { id: input.id, status: 'error', error: { code: 'nothing-to-insert' } };
    }
    if (options.insertingPosition === 'custom' && options.customPostionOptions === 'headerName') {
      const header = splitCsv(text, true, options.commentCharacter, true, options.separator, options.quoteChar)[0];
      if (header && !header.includes(options.headerName)) {
        return { id: input.id, status: 'error', error: { code: 'unknown-column' } };
      }
    }
    return { id: input.id, status: 'ok', text: main(text, options) };
  },
});
