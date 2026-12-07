import ListNumbers from '~icons/tabler/list-numbers';
import { replaceSpecialCharacters } from '../_omni-utils/number-separator';
import { listOfIntegers } from './service';
import { defineVkTool } from '@/virki/kit/define-vk-tool';

export const tool = defineVkTool({
  id: 'number-generator',
  template: 'texto',
  category: 'Maths',
  icon: ListNumbers,
  keywords: ['generate', 'numbers', 'list', 'count', 'gerar', 'números', 'lista', 'contagem'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/number/generate',
    license: 'MIT',
  },
  noInput: true,
  options: [
    { kind: 'number', key: 'firstValue', default: 1 },
    { kind: 'number', key: 'step', default: 1 },
    { kind: 'number', key: 'numberOfNumbers', default: 10, min: 0 },
    { kind: 'text', key: 'separator', default: '\\n' },
  ],
  run: async (input, opts) => ({
    id: input.id,
    status: 'ok',
    text: replaceSpecialCharacters(listOfIntegers(
      Number(opts.firstValue),
      Number(opts.numberOfNumbers),
      Number(opts.step),
      (opts.separator as string | null) ?? '',
    )),
  }),
});
