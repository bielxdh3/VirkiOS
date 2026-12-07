import Book from '~icons/tabler/book';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { convertPdfToEpub } from './service';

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
  errors: ['bad-pdf'],
  run: async ({ id, file, password }, _opts, ctx) => {
    try {
      const out = await convertPdfToEpub(file!, { password, signal: ctx.signal, progress: ctx.progress });
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if ((error as Error)?.name === 'PasswordException') {
        return password ? { id, status: 'locked', error: { code: 'wrong-password' } } : { id, status: 'locked' };
      }
      return { id, status: 'error', error: { code: 'bad-pdf', details: String(error) } };
    }
  },
});
