import CopyPlus from '~icons/tabler/copy-plus';
import { listResult } from '../_omni-utils/list';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type SplitOperatorType, duplicateList } from './service';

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
  errors: ['bad-regex', 'bad-copies'],
  run: async (input, opts) => listResult(input, { type: opts.splitOperatorType, separator: opts.splitSeparator }, (text) => duplicateList(
    opts.splitOperatorType as SplitOperatorType,
    String(opts.splitSeparator),
    String(opts.joinSeparator),
    text,
    Boolean(opts.concatenate),
    Boolean(opts.reverse),
    Number.parseFloat(String(opts.copy)),
  ), 'bad-copies'),
});
