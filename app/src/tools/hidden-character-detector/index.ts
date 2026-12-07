import Spy from '~icons/tabler/spy';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { translate as t } from '@/plugins/i18n.plugin';
import { textRun } from '../_omni-utils/text-run';
import { analyzeHiddenCharacters, formatReport } from './service';

export const tool = defineVkTool({
  id: 'hidden-character-detector',
  template: 'texto',
  category: 'Text',
  icon: Spy,
  keywords: ['hidden', 'invisible', 'unicode', 'rtl', 'zero width', 'oculto', 'invisível', 'caractere'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/hidden-character-detector',
    license: 'MIT',
  },
  options: [
    { kind: 'toggle', key: 'showUnicodeCodes', default: true },
    { kind: 'toggle', key: 'highlightRTL', default: true },
    { kind: 'toggle', key: 'showInvisibleChars', default: true },
    { kind: 'toggle', key: 'includeZeroWidthChars', default: true },
  ],
  run: textRun((value, opts) => {
    const options = {
      showUnicodeCodes: Boolean(opts.showUnicodeCodes),
      highlightRTL: Boolean(opts.highlightRTL),
      showInvisibleChars: Boolean(opts.showInvisibleChars),
      includeZeroWidthChars: Boolean(opts.includeZeroWidthChars),
    };
    return formatReport(analyzeHiddenCharacters(value, options), options, (key, values) => t(`tools.hidden-character-detector.report.${key}`, values ?? {}));
  }),
});
