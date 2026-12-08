import Book from '~icons/tabler/book';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { NoTextError, convertPdfToEpub } from './service';
import { getCurrentLocale, translate as t } from '@/plugins/i18n.plugin';

export const tool = defineVkTool({
  id: 'pdf-to-epub',
  template: 'arquivos',
  category: 'PDF',
  icon: Book,
  keywords: ['pdf', 'epub', 'convert', 'ebook', 'converter', 'livro digital'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/pdf/pdf-to-epub',
    license: 'MIT',
  },
  accept: { mime: ['application/pdf'], ext: ['.pdf'] },
  options: [],
  errors: ['no-text', 'bad-pdf'],
  run: async ({ id, file, password }, _opts, ctx) => {
    try {
      const out = await convertPdfToEpub(file!, {
        password,
        signal: ctx.signal,
        progress: ctx.progress,
        language: getCurrentLocale(),
        pageTitle: (n) => t('tools.pdf-to-epub.pageTitle', { n }),
      });
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if ((error as Error)?.name === 'PasswordException') {
        return password ? { id, status: 'locked', error: { code: 'wrong-password' } } : { id, status: 'locked' };
      }
      return { id, status: 'error', error: { code: error instanceof NoTextError ? 'no-text' : 'bad-pdf', details: String(error) } };
    }
  },
});
