import Abc from '~icons/tabler/abc';
import { getCurrentLocale } from '@/plugins/i18n.plugin';
import { defineVkTool } from '@/virki/kit/define-vk-tool';

export const tool = defineVkTool({
  id: 'number-to-words',
  template: 'texto',
  category: 'Maths',
  icon: Abc,
  keywords: ['number', 'words', 'spell', 'cheque', 'convert', 'número', 'extenso', 'por extenso'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/number/number-to-words',
    license: 'MIT',
  },
  errors: ['not-a-number'],
  options: [
    { kind: 'toggle', key: 'uppercase', default: false },
    { kind: 'toggle', key: 'useAnd', default: true },
  ],
  run: async (input, opts) => {
    // Loaded on first use: to-words carries every language and must stay out of the app's main bundle.
    const { numberToWords } = await import('./service');
    const lines = (input.text ?? '').split('\n');
    const text = numberToWords(input.text ?? '', { uppercase: Boolean(opts.uppercase), useAnd: Boolean(opts.useAnd) }, getCurrentLocale());
    const words = text.split('\n');
    // A line the converter cannot read comes back blank: say so instead of showing a gap.
    if (lines.some((line, index) => line.trim() && !words[index])) {
      return { id: input.id, status: 'error', error: { code: 'not-a-number' } };
    }
    return { id: input.id, status: 'ok', text };
  },
});
