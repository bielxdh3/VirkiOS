import Brackets from '~icons/tabler/brackets';
import { listResult } from '../_omni-utils/list';
import { replaceSpecialCharacters } from '../_omni-utils/special-chars';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type SplitOperatorType, wrapList } from './service';

export const tool = defineVkTool({
  id: 'list-wrap',
  template: 'texto',
  category: 'Text',
  icon: Brackets,
  keywords: ['wrap', 'add', 'quotes', 'brackets', 'prefix', 'suffix', 'list', 'envolver', 'aspas', 'colchetes', 'prefixo', 'sufixo', 'lista'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/list/wrap',
    license: 'MIT',
  },
  options: [
    { kind: 'segmented', key: 'splitOperatorType', values: ['symbol', 'regex'], default: 'symbol' },
    { kind: 'text', key: 'splitSeparator', default: ',' },
    { kind: 'text', key: 'joinSeparator', default: ',' },
    { kind: 'toggle', key: 'deleteEmptyItems', default: true },
    { kind: 'text', key: 'left', default: '"' },
    { kind: 'text', key: 'right', default: '"' },
  ],
  errors: ['bad-regex'],
  run: async (input, opts) => listResult(input, { type: opts.splitOperatorType, separator: opts.splitSeparator }, (text, splitSeparator) => wrapList(
    opts.splitOperatorType as SplitOperatorType,
    text,
    splitSeparator,
    replaceSpecialCharacters(String(opts.joinSeparator)),
    Boolean(opts.deleteEmptyItems),
    replaceSpecialCharacters(String(opts.left)),
    replaceSpecialCharacters(String(opts.right)),
  )),
});
