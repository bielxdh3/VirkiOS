import Scissors from '~icons/tabler/scissors';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { extractSubstring } from './service';

export const tool = defineVkTool({
  id: 'extract-substring',
  template: 'texto',
  category: 'Text',
  icon: Scissors,
  keywords: ['substring', 'extract', 'slice', 'trecho', 'extrair', 'recortar', 'pedaço'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/extract-substring',
    license: 'MIT',
  },
  errors: ['invalid-start', 'invalid-length'],
  options: [
    { kind: 'number', key: 'start', default: 1, min: 1 },
    { kind: 'number', key: 'length', default: 5, min: 0 },
    { kind: 'toggle', key: 'multiLine', default: false },
    { kind: 'toggle', key: 'reverse', default: false },
  ],
  run: textRun(
    (value, opts) => extractSubstring(
      value,
      Number.parseInt(String(opts.start), 10),
      Number.parseInt(String(opts.length), 10),
      Boolean(opts.multiLine),
      Boolean(opts.reverse),
    ),
    (error) => (error.message.startsWith('Start') ? 'invalid-start' : 'invalid-length'),
  ),
});
