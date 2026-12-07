import Transform from '~icons/tabler/transform';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type InitialValuesType, transposeCSV } from './service';

export const tool = defineVkTool({
  id: 'transpose-csv',
  template: 'texto',
  category: 'Data',
  icon: Transform,
  keywords: ['csv', 'transpose', 'transpor', 'linhas', 'colunas', 'matriz'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/csv/transpose-csv',
    license: 'MIT',
  },
  options: [
    { kind: 'text', key: 'separator', default: ',' },
    { kind: 'text', key: 'quoteChar', default: '"' },
    { kind: 'text', key: 'commentCharacter', default: '#' },
    { kind: 'toggle', key: 'customFill', default: false },
    { kind: 'text', key: 'customFillValue', default: 'x' },
  ],
  run: async (input, opts) => {
    const text = input.text ?? '';
    return {
      id: input.id,
      status: 'ok',
      text: text.trim() ? transposeCSV(text, opts as InitialValuesType) : '',
    };
  },
});
