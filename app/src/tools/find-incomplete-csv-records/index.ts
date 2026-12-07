import TableOff from '~icons/tabler/table-off';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type InitialValuesType, findIncompleteCsvRecords } from './service';

export const tool = defineVkTool({
  id: 'find-incomplete-csv-records',
  template: 'texto',
  category: 'Data',
  icon: TableOff,
  keywords: ['csv', 'find', 'incomplete', 'records', 'missing', 'incompleto', 'faltando', 'verificar'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/csv/find-incomplete-csv-records',
    license: 'MIT',
  },
  options: [
    { kind: 'text', key: 'csvSeparator', default: ',' },
    { kind: 'text', key: 'quoteCharacter', default: '"' },
    { kind: 'text', key: 'commentCharacter', default: '#' },
    { kind: 'toggle', key: 'emptyLines', default: true },
    { kind: 'toggle', key: 'emptyValues', default: true },
    { kind: 'toggle', key: 'messageLimit', default: false },
    { kind: 'number', key: 'messageNumber', default: 10, min: 1 },
  ],
  errors: ['message-number'],
  run: async (input, opts) => {
    const text = input.text ?? '';
    if (!text.trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    const options = { ...(opts as InitialValuesType), messageNumber: Number(opts.messageNumber) };
    if (options.messageLimit && options.messageNumber <= 0) {
      return { id: input.id, status: 'error', error: { code: 'message-number' } };
    }
    return { id: input.id, status: 'ok', text: findIncompleteCsvRecords(text, options) };
  },
});
