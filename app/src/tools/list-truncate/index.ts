import Scissors from '~icons/tabler/scissors';
import { listResult } from '../_omni-utils/list';
import { replaceSpecialCharacters } from '../_omni-utils/special-chars';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type SplitOperatorType, truncateList } from './service';

export const tool = defineVkTool({
  id: 'list-truncate',
  template: 'texto',
  category: 'Text',
  icon: Scissors,
  keywords: ['truncate', 'cut', 'limit', 'list', 'cortar', 'limitar', 'primeiros', 'lista'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/list/truncate',
    license: 'MIT',
  },
  options: [
    { kind: 'segmented', key: 'splitOperatorType', values: ['symbol', 'regex'], default: 'symbol' },
    { kind: 'text', key: 'splitSeparator', default: ',' },
    { kind: 'text', key: 'joinSeparator', default: ',' },
    { kind: 'number', key: 'length', default: 3, min: 0 },
    { kind: 'toggle', key: 'end', default: true },
  ],
  errors: ['bad-regex', 'bad-length'],
  run: async (input, opts) => listResult(input, { type: opts.splitOperatorType, separator: opts.splitSeparator }, (text, splitSeparator) => {
    const length = Number.parseInt(String(opts.length), 10);
    return truncateList(
      opts.splitOperatorType as SplitOperatorType,
      text,
      splitSeparator,
      replaceSpecialCharacters(String(opts.joinSeparator)),
      Boolean(opts.end),
      Number.isNaN(length) ? undefined : length,
    );
  }, 'bad-length'),
});
