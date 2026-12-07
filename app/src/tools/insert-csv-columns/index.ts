import ColumnInsertRight from '~icons/tabler/column-insert-right';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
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
  run: async (input, opts) => {
    const text = input.text ?? '';
    const options = {
      ...(opts as InitialValuesType),
      // As on the original screen, switching the custom fill off also forgets its value.
      customFillValue: opts.customFill ? String(opts.customFillValue) : '',
      rowNumber: Number(opts.rowNumber),
    };
    return { id: input.id, status: 'ok', text: text.trim() ? main(text, options) : '' };
  },
});
