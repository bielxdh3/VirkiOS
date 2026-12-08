import ArrowsSplit from '~icons/tabler/arrows-split';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { replaceSpecialCharacters } from '../_omni-utils/special-chars';
import { compute } from './service';
import type { SplitOperatorType } from './service';

function errorCode(error: Error) {
  if (error instanceof SyntaxError) {
    return 'invalid-regex';
  }
  if (error.message.startsWith('Text length')) {
    return 'text-too-short';
  }
  return error.message.startsWith('Number of chunks') ? 'invalid-chunks' : 'invalid-length';
}

export const tool = defineVkTool({
  id: 'split-text',
  template: 'texto',
  category: 'Text',
  icon: ArrowsSplit,
  keywords: ['split', 'separator', 'chunks', 'dividir', 'separar', 'quebrar', 'partes'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/split',
    license: 'MIT',
  },
  errors: ['invalid-length', 'invalid-chunks', 'text-too-short', 'invalid-regex'],
  options: [
    { kind: 'select', key: 'splitSeparatorType', values: ['symbol', 'regex', 'length', 'chunks'], default: 'symbol' },
    { kind: 'text', key: 'symbolValue', default: ' ' },
    { kind: 'text', key: 'regexValue', default: '/\\s+/' },
    { kind: 'number', key: 'lengthValue', default: 16, min: 1 },
    { kind: 'number', key: 'chunksValue', default: 4, min: 1 },
    { kind: 'text', key: 'outputSeparator', default: '\\n' },
    { kind: 'text', key: 'charBeforeChunk', default: '' },
    { kind: 'text', key: 'charAfterChunk', default: '' },
  ],
  run: textRun(
    (value, opts) => compute(
      opts.splitSeparatorType as SplitOperatorType,
      value,
      String(opts.symbolValue ?? ''),
      String(opts.regexValue ?? ''),
      Number(opts.lengthValue),
      Number(opts.chunksValue),
      replaceSpecialCharacters(String(opts.charBeforeChunk ?? '')),
      replaceSpecialCharacters(String(opts.charAfterChunk ?? '')),
      replaceSpecialCharacters(String(opts.outputSeparator ?? '')),
    ),
    errorCode,
  ),
});
