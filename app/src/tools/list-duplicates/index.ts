import CopyPlus from '~icons/tabler/copy-plus';
import { listResult } from '../_omni-utils/list';
import { replaceSpecialCharacters } from '../_omni-utils/special-chars';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type SplitOperatorType, duplicateList } from './service';

// More characters than this freezes or crashes the tab.
const MAX_RESULT = 50_000_000;

export const tool = defineVkTool({
  id: 'list-duplicates',
  template: 'texto',
  category: 'Text',
  icon: CopyPlus,
  keywords: ['duplicate', 'list', 'repeat', 'copies', 'duplicar', 'lista', 'repetir', 'cópias'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/list/duplicate',
    license: 'MIT',
  },
  options: [
    { kind: 'segmented', key: 'splitOperatorType', values: ['symbol', 'regex'], default: 'symbol' },
    { kind: 'text', key: 'splitSeparator', default: ' ' },
    { kind: 'text', key: 'joinSeparator', default: ' ' },
    { kind: 'number', key: 'copy', default: 2, min: 0.1 },
    { kind: 'toggle', key: 'concatenate', default: true },
    { kind: 'toggle', key: 'reverse', default: false },
  ],
  errors: ['bad-regex', 'bad-copies', 'too-big'],
  run: async (input, opts) => listResult(input, { type: opts.splitOperatorType, separator: opts.splitSeparator }, (text, splitSeparator) => {
    const copies = Number.parseFloat(String(opts.copy));
    // The copied service builds `copies - 1` extra lists here and throws a RangeError, which would read as `too-big`.
    if (copies < 1 && (opts.reverse || !opts.concatenate)) {
      throw new Error('Less than 1 copy only works with the copies at the end and not reversed');
    }
    if (text.length * copies > MAX_RESULT) {
      throw new RangeError('Result too big');
    }
    return duplicateList(
      opts.splitOperatorType as SplitOperatorType,
      splitSeparator,
      replaceSpecialCharacters(String(opts.joinSeparator)),
      text,
      Boolean(opts.concatenate),
      Boolean(opts.reverse),
      copies,
    );
  }, 'bad-copies'),
});
