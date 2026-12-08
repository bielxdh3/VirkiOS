import LayoutGrid from '~icons/tabler/layout-grid';
import { formatNumber, listResult } from '../_omni-utils/list';
import { replaceSpecialCharacters } from '../_omni-utils/special-chars';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type SplitOperatorType, chunkList } from './service';

export const tool = defineVkTool({
  id: 'list-chunk',
  template: 'texto',
  category: 'Text',
  icon: LayoutGrid,
  keywords: ['chunk', 'group', 'partition', 'list', 'agrupar', 'blocos', 'dividir', 'lista'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/list/group',
    license: 'MIT',
  },
  options: [
    { kind: 'segmented', key: 'splitOperatorType', values: ['symbol', 'regex'], default: 'symbol' },
    { kind: 'text', key: 'splitSeparator', default: ',' },
    { kind: 'number', key: 'groupNumber', default: 2, min: 1 },
    { kind: 'text', key: 'itemSeparator', default: ',' },
    { kind: 'text', key: 'groupSeparator', default: '\\n' },
    { kind: 'text', key: 'leftWrap', default: '[' },
    { kind: 'text', key: 'rightWrap', default: ']' },
    { kind: 'toggle', key: 'deleteEmptyItems', default: true },
    { kind: 'toggle', key: 'padNonFullGroup', default: false },
    { kind: 'text', key: 'paddingChar', default: '...' },
  ],
  errors: ['bad-regex'],
  run: async (input, opts) => listResult(input, { type: opts.splitOperatorType, separator: opts.splitSeparator }, (text, splitSeparator) => chunkList(
    opts.splitOperatorType as SplitOperatorType,
    splitSeparator,
    text,
    formatNumber(opts.groupNumber as number, 1),
    replaceSpecialCharacters(String(opts.itemSeparator)),
    replaceSpecialCharacters(String(opts.leftWrap)),
    replaceSpecialCharacters(String(opts.rightWrap)),
    replaceSpecialCharacters(String(opts.groupSeparator)),
    Boolean(opts.deleteEmptyItems),
    Boolean(opts.padNonFullGroup),
    replaceSpecialCharacters(String(opts.paddingChar)),
  )),
});
