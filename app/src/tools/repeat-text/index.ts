import Repeat from '~icons/tabler/repeat';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { replaceSpecialCharacters } from '../_omni-utils/special-chars';
import { repeatText } from './service';

export const tool = defineVkTool({
  id: 'repeat-text',
  template: 'texto',
  category: 'Text',
  icon: Repeat,
  keywords: ['repeat', 'duplicate', 'repetir', 'duplicar', 'texto'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/repeat',
    license: 'MIT',
  },
  errors: ['too-big'],
  options: [
    { kind: 'number', key: 'repeatAmount', default: 5, min: 0 },
    { kind: 'text', key: 'delimiter', default: '' },
  ],
  run: textRun(
    (value, opts) => repeatText({
      textToRepeat: value,
      repeatAmount: String(opts.repeatAmount ?? ''),
      delimiter: replaceSpecialCharacters(String(opts.delimiter ?? '')),
    }, value),
    () => 'too-big',
  ),
});
