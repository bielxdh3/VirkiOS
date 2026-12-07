import RotateClockwise from '~icons/tabler/rotate-clockwise';
import { formatNumber, listResult } from '../_omni-utils/list';
import { replaceSpecialCharacters } from '../_omni-utils/special-chars';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type SplitOperatorType, rotateList } from './service';

export const tool = defineVkTool({
  id: 'list-rotate',
  template: 'texto',
  category: 'Text',
  icon: RotateClockwise,
  keywords: ['rotate', 'shift', 'list', 'girar', 'rotacionar', 'deslocar', 'lista'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/list/rotate',
    license: 'MIT',
  },
  options: [
    { kind: 'segmented', key: 'splitOperatorType', values: ['symbol', 'regex'], default: 'symbol' },
    { kind: 'text', key: 'splitSeparator', default: ',' },
    { kind: 'toggle', key: 'right', default: true },
    { kind: 'number', key: 'step', default: 1, min: 1 },
    { kind: 'text', key: 'joinSeparator', default: ',' },
  ],
  errors: ['bad-regex'],
  run: async (input, opts) => listResult(input, { type: opts.splitOperatorType, separator: opts.splitSeparator }, (text, splitSeparator) => rotateList(
    opts.splitOperatorType as SplitOperatorType,
    text,
    splitSeparator,
    replaceSpecialCharacters(String(opts.joinSeparator)),
    Boolean(opts.right),
    formatNumber(opts.step as number, 1),
  )),
});
