import MathFunction from '~icons/tabler/math-function';
import { replaceSpecialCharacters } from '../_omni-utils/number-separator';
import { generateArithmeticSequence } from './service';
import { defineVkTool } from '@/virki/kit/define-vk-tool';

export const tool = defineVkTool({
  id: 'arithmetic-sequence',
  template: 'texto',
  category: 'Maths',
  icon: MathFunction,
  keywords: ['arithmetic', 'sequence', 'math', 'progression', 'sequência', 'aritmética', 'progressão', 'PA'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/number/arithmetic-sequence',
    license: 'MIT',
  },
  noInput: true,
  options: [
    { kind: 'number', key: 'firstTerm', default: 1 },
    { kind: 'number', key: 'commonDifference', default: 2 },
    { kind: 'number', key: 'numberOfTerms', default: 10, min: 1, max: 1000 },
    { kind: 'text', key: 'separator', default: ', ' },
  ],
  run: async (input, opts) => ({
    id: input.id,
    status: 'ok',
    text: replaceSpecialCharacters(generateArithmeticSequence(
      Number(opts.firstTerm),
      Number(opts.commonDifference),
      Number(opts.numberOfTerms),
      (opts.separator as string | null) ?? '',
    )),
  }),
});
