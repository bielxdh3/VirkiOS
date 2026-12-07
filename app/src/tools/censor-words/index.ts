import EyeOff from '~icons/tabler/eye-off';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { censorText } from './service';

export const tool = defineVkTool({
  id: 'censor-words',
  template: 'texto',
  category: 'Text',
  icon: EyeOff,
  keywords: ['censor', 'words', 'mask', 'censurar', 'palavras', 'palavrão', 'ocultar', 'esconder'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/censor',
    license: 'MIT',
  },
  errors: ['invalid-symbol'],
  options: [
    { kind: 'textarea', key: 'wordsToCensor', default: '' },
    { kind: 'toggle', key: 'censoredBySymbol', default: true },
    { kind: 'text', key: 'censorSymbol', default: '█' },
    { kind: 'toggle', key: 'eachLetter', default: true },
    { kind: 'text', key: 'censorWord', default: 'CENSORED' },
  ],
  run: textRun(
    (value, opts) => censorText(value, {
      wordsToCensor: String(opts.wordsToCensor ?? ''),
      censoredBySymbol: Boolean(opts.censoredBySymbol),
      censorSymbol: String(opts.censorSymbol ?? ''),
      eachLetter: Boolean(opts.eachLetter),
      censorWord: String(opts.censorWord ?? ''),
    }),
    () => 'invalid-symbol',
  ),
});
