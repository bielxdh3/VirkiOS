import ArrowsShuffle from '~icons/tabler/arrows-shuffle';
import { listResult } from '../_omni-utils/list';
import { replaceSpecialCharacters } from '../_omni-utils/special-chars';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type SplitOperatorType, isNumber, shuffleList } from './service';

export const tool = defineVkTool({
  id: 'list-shuffle',
  template: 'texto',
  category: 'Text',
  icon: ArrowsShuffle,
  keywords: ['shuffle', 'random', 'draw', 'list', 'embaralhar', 'sortear', 'aleatório', 'lista'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/list/shuffle',
    license: 'MIT',
  },
  options: [
    { kind: 'segmented', key: 'splitOperatorType', values: ['symbol', 'regex'], default: 'symbol' },
    { kind: 'text', key: 'splitSeparator', default: ',' },
    { kind: 'text', key: 'length', default: '' },
    { kind: 'text', key: 'joinSeparator', default: ',' },
  ],
  errors: ['bad-regex', 'bad-length'],
  run: async (input, opts) => listResult(input, { type: opts.splitOperatorType, separator: opts.splitSeparator }, (text, splitSeparator) => shuffleList(
    opts.splitOperatorType as SplitOperatorType,
    text,
    splitSeparator,
    replaceSpecialCharacters(String(opts.joinSeparator)),
    isNumber(String(opts.length)) ? Number(opts.length) : undefined,
  ), 'bad-length'),
});
