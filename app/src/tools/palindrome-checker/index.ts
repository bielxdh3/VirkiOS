import Checks from '~icons/tabler/checks';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { palindromeList } from './service';

export const tool = defineVkTool({
  id: 'palindrome-checker',
  template: 'texto',
  category: 'Text',
  icon: Checks,
  keywords: ['palindrome', 'check', 'palíndromo', 'verificar', 'conferir'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/palindrome',
    license: 'MIT',
  },
  live: true,
  errors: ['invalid-regex'],
  options: [
    { kind: 'segmented', key: 'splitOperatorType', values: ['symbol', 'regex'], default: 'symbol' },
    { kind: 'text', key: 'symbolValue', default: ' ' },
    { kind: 'text', key: 'regexValue', default: '\\s+' },
  ],
  run: textRun(
    (value, opts) => {
      const type = opts.splitOperatorType === 'regex' ? 'regex' : 'symbol';
      return palindromeList(type, value, String((type === 'regex' ? opts.regexValue : opts.symbolValue) ?? ''));
    },
    (error) => (error instanceof SyntaxError ? 'invalid-regex' : 'falha'),
  ),
});
