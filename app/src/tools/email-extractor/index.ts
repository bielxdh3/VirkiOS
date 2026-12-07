import Mail from '~icons/tabler/mail';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { extractEmails } from './service';

export const tool = defineVkTool({
  id: 'email-extractor',
  template: 'texto',
  category: 'Text',
  icon: Mail,
  keywords: ['email', 'extract', 'addresses', 'e-mail', 'extrair', 'endereços'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/email-extractor',
    license: 'MIT',
  },
  options: [
    { kind: 'toggle', key: 'unique', default: true },
  ],
  run: textRun((value, opts) => extractEmails(value, Boolean(opts.unique))),
});
