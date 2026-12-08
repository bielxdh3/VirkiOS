import LetterCaseToggle from '~icons/tabler/letter-case-toggle';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { randomizeCase } from './service';

export const tool = defineVkTool({
  id: 'randomize-case',
  template: 'texto',
  category: 'Text',
  icon: LetterCaseToggle,
  keywords: ['random', 'case', 'uppercase', 'lowercase', 'maiúsculas', 'minúsculas', 'aleatório'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/randomize-case',
    license: 'MIT',
  },
  options: [],
  run: textRun((value) => randomizeCase(value)),
});
