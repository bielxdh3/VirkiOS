import BracketsOff from '~icons/tabler/brackets-off';
import { listResult } from '../_omni-utils/list';
import { replaceSpecialCharacters } from '../_omni-utils/special-chars';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type SplitOperatorType, unwrapList } from './service';

export const tool = defineVkTool({
  id: 'list-unwrap',
  template: 'texto',
  category: 'Text',
  icon: BracketsOff,
  keywords: ['unwrap', 'remove', 'quotes', 'brackets', 'list', 'desembrulhar', 'tirar', 'aspas', 'colchetes', 'lista'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/list/unwrap',
    license: 'MIT',
  },
  options: [
    { kind: 'segmented', key: 'splitOperatorType', values: ['symbol', 'regex'], default: 'symbol' },
    { kind: 'text', key: 'splitSeparator', default: '\n' },
    { kind: 'text', key: 'joinSeparator', default: '\n' },
    { kind: 'text', key: 'left', default: '' },
    { kind: 'text', key: 'right', default: '' },
    { kind: 'toggle', key: 'multiLevel', default: true },
    { kind: 'toggle', key: 'trimItems', default: true },
    { kind: 'toggle', key: 'deleteEmptyItems', default: true },
  ],
  errors: ['bad-regex'],
  // The default separators are line breaks, which a one-line field shows as empty: so empty means line break.
  run: async (input, opts) => {
    const separator = String(opts.splitSeparator) || '\n';
    return listResult(input, { type: opts.splitOperatorType, separator }, (text, splitSeparator) => unwrapList(
      opts.splitOperatorType as SplitOperatorType,
      text,
      splitSeparator,
      replaceSpecialCharacters(String(opts.joinSeparator)) || '\n',
      Boolean(opts.deleteEmptyItems),
      Boolean(opts.multiLevel),
      Boolean(opts.trimItems),
      String(opts.left),
      String(opts.right),
    ));
  },
});
