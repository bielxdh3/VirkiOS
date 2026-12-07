import ArrowsLeftRight from '~icons/tabler/arrows-left-right';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { createPalindromeList } from './service';

export const tool = defineVkTool({
  id: 'create-palindrome',
  template: 'texto',
  category: 'Text',
  icon: ArrowsLeftRight,
  keywords: ['palindrome', 'create', 'mirror', 'palíndromo', 'criar', 'espelhar'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/create-palindrome',
    license: 'MIT',
  },
  options: [
    { kind: 'toggle', key: 'lastChar', default: true },
    { kind: 'toggle', key: 'multiLine', default: false },
  ],
  run: textRun((value, opts) => createPalindromeList(value, Boolean(opts.lastChar), Boolean(opts.multiLine))),
});
