import Separator from '~icons/tabler/separator';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type InitialValuesType, changeCsvSeparator } from './service';

export const tool = defineVkTool({
  id: 'change-csv-separator',
  template: 'texto',
  category: 'Data',
  icon: Separator,
  keywords: ['csv', 'separator', 'delimiter', 'change', 'separador', 'delimitador', 'trocar'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/csv/change-csv-separator',
    license: 'MIT',
  },
  options: [
    { kind: 'text', key: 'inputSeparator', default: ',' },
    { kind: 'text', key: 'inputQuoteCharacter', default: '"' },
    { kind: 'text', key: 'commentCharacter', default: '#' },
    { kind: 'toggle', key: 'emptyLines', default: false },
    { kind: 'text', key: 'outputSeparator', default: ';' },
    { kind: 'toggle', key: 'outputQuoteAll', default: false },
    { kind: 'text', key: 'OutputQuoteCharacter', default: '"' },
  ],
  run: async (input, opts) => {
    const text = input.text ?? '';
    return {
      id: input.id,
      status: 'ok',
      text: text.trim() ? changeCsvSeparator(text, opts as InitialValuesType) : '',
    };
  },
});
