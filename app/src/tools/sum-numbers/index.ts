import Sum from '~icons/tabler/sum';
import { compute } from './service';
import type { NumberExtractionType } from './service';
import { defineVkTool } from '@/virki/kit/define-vk-tool';

export const tool = defineVkTool({
  id: 'sum-numbers',
  template: 'texto',
  category: 'Maths',
  icon: Sum,
  keywords: ['sum', 'add', 'total', 'calculate', 'somar', 'soma', 'números', 'adição'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/number/sum',
    license: 'MIT',
  },
  options: [
    { kind: 'segmented', key: 'extractionType', default: 'smart', values: ['smart', 'delimiter'] },
    { kind: 'text', key: 'separator', default: '\\n' },
    { kind: 'toggle', key: 'printRunningSum', default: false },
  ],
  run: async (input, opts) => {
    const text = input.text ?? '';
    return {
      id: input.id,
      status: 'ok',
      // Nothing typed gives nothing, not "0".
      text: text.trim() ? compute(text, opts.extractionType as NumberExtractionType, Boolean(opts.printRunningSum), (opts.separator as string | null) ?? '') : '',
    };
  },
});
