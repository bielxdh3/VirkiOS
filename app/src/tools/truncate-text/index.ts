import TextWrapDisabled from '~icons/tabler/text-wrap-disabled';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { truncateText } from './service';
import type { truncationSideType } from './service';

export const tool = defineVkTool({
  id: 'truncate-text',
  template: 'texto',
  category: 'Text',
  icon: TextWrapDisabled,
  keywords: ['truncate', 'cut', 'length', 'truncar', 'cortar', 'encurtar', 'limite'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/truncate',
    license: 'MIT',
  },
  errors: ['negative-length', 'indicator-too-long'],
  options: [
    { kind: 'segmented', key: 'truncationSide', values: ['right', 'left'], default: 'right' },
    { kind: 'number', key: 'maxLength', default: 15, min: 0 },
    { kind: 'toggle', key: 'lineByLine', default: false },
    { kind: 'toggle', key: 'addIndicator', default: false },
    { kind: 'text', key: 'indicator', default: '' },
  ],
  run: textRun(
    (value, opts) => truncateText({
      textToTruncate: value,
      truncationSide: opts.truncationSide as truncationSideType,
      maxLength: String(opts.maxLength ?? ''),
      lineByLine: Boolean(opts.lineByLine),
      addIndicator: Boolean(opts.addIndicator),
      indicator: String(opts.indicator ?? ''),
    }, value),
    (error) => (error.message.startsWith('Indicator') ? 'indicator-too-long' : 'negative-length'),
  ),
});
