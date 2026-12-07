import TrendingUp from '~icons/tabler/trending-up';
import { listResult } from '../_omni-utils/list';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type DisplayFormat, type SortingMethod, type SplitOperatorType, TopItemsList } from './service';

export const tool = defineVkTool({
  id: 'list-most-popular',
  template: 'texto',
  category: 'Text',
  icon: TrendingUp,
  keywords: ['most', 'popular', 'frequent', 'count', 'list', 'frequentes', 'repetidos', 'contar', 'lista'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/list/find-most-popular',
    license: 'MIT',
  },
  options: [
    { kind: 'segmented', key: 'splitSeparatorType', values: ['symbol', 'regex'], default: 'symbol' },
    { kind: 'text', key: 'splitSeparator', default: ',' },
    { kind: 'toggle', key: 'deleteEmptyItems', default: false },
    { kind: 'toggle', key: 'trimItems', default: false },
    { kind: 'toggle', key: 'ignoreItemCase', default: false },
    { kind: 'segmented', key: 'displayFormat', values: ['percentage', 'count', 'total'], default: 'count' },
    { kind: 'segmented', key: 'sortingMethod', values: ['alphabetic', 'count'], default: 'alphabetic' },
  ],
  errors: ['bad-regex'],
  run: async (input, opts) => listResult(input, { type: opts.splitSeparatorType, separator: opts.splitSeparator }, (text, splitSeparator) => TopItemsList(
    opts.splitSeparatorType as SplitOperatorType,
    opts.sortingMethod as SortingMethod,
    opts.displayFormat as DisplayFormat,
    splitSeparator,
    text,
    Boolean(opts.deleteEmptyItems),
    Boolean(opts.ignoreItemCase),
    Boolean(opts.trimItems),
  )),
});
