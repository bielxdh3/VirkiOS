import ArrowsJoin from '~icons/tabler/arrows-join';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { replaceSpecialCharacters } from '../_omni-utils/special-chars';
import { mergeText } from './service';

export const tool = defineVkTool({
  id: 'join-text',
  template: 'texto',
  category: 'Text',
  icon: ArrowsJoin,
  keywords: ['join', 'merge', 'lines', 'juntar', 'unir', 'linhas', 'texto'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/join',
    license: 'MIT',
  },
  options: [
    { kind: 'text', key: 'joinCharacter', default: '' },
    { kind: 'toggle', key: 'deleteBlank', default: true },
    { kind: 'toggle', key: 'deleteTrailing', default: true },
  ],
  run: textRun((value, opts) => mergeText(
    value,
    Boolean(opts.deleteBlank),
    Boolean(opts.deleteTrailing),
    replaceSpecialCharacters(String(opts.joinCharacter ?? '')),
  )),
});
