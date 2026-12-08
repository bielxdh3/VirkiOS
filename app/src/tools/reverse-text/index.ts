import ArrowsLeftRight from '~icons/tabler/arrows-left-right';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { stringReverser } from './service';

export const tool = defineVkTool({
  id: 'reverse-text',
  template: 'texto',
  category: 'Text',
  icon: ArrowsLeftRight,
  keywords: ['reverse', 'text', 'mirror', 'inverter', 'reverter', 'texto', 'espelho'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/reverse',
    license: 'MIT',
  },
  options: [
    { kind: 'toggle', key: 'multiLine', default: true },
    { kind: 'toggle', key: 'emptyItems', default: false },
    { kind: 'toggle', key: 'trim', default: false },
  ],
  run: async (input, opts) => ({
    id: input.id,
    status: 'ok',
    text: stringReverser(input.text ?? '', Boolean(opts.multiLine), Boolean(opts.emptyItems), Boolean(opts.trim)),
  }),
});
