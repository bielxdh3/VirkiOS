import Lock from '~icons/tabler/lock';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { rot13 } from './service';

export const tool = defineVkTool({
  id: 'rot13',
  template: 'texto',
  category: 'Text',
  icon: Lock,
  keywords: ['rot13', 'cipher', 'caesar', 'encode', 'cifra', 'césar', 'codificar'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/rot13',
    license: 'MIT',
  },
  options: [],
  run: textRun((value) => rot13(value)),
});
